const cron = require('node-cron');
const alertEngine = require('./alertEngine');
const reportGenerator = require('./reportGenerator');
const notificationService = require('./notificationService');
const { ReportSubscription, ReportHistory } = require('../models');
const config = require('../config');
const logger = require('../utils/logger');

class SchedulerService {
  constructor() {
    this.tasks = new Map();
    this.running = false;
  }

  async start() {
    if (this.running) return;

    logger.info('Starting scheduler service...');

    this.startAlertEvaluation();
    await this.startReportSubscriptions();
    this.startReportCleanup();

    this.running = true;
    logger.info('Scheduler service started');
  }

  startAlertEvaluation() {
    const task = cron.schedule('*/1 * * * *', async () => {
      try {
        const result = await alertEngine.runAlertEvaluation();
        logger.info(`Alert evaluation: ${result.triggeredAlerts} alerts triggered`);
      } catch (error) {
        logger.error(`Alert evaluation error: ${error.message}`);
      }
    });

    this.tasks.set('alert-evaluation', task);
    logger.info('Alert evaluation scheduler started (every 1 minute)');
  }

  async startReportSubscriptions() {
    const subscriptions = await ReportSubscription.findAll({
      where: { isEnabled: true, deletedAt: null },
    });

    for (const subscription of subscriptions) {
      this.scheduleReportSubscription(subscription);
    }

    logger.info(`Started ${subscriptions.length} report subscriptions`);
  }

  scheduleReportSubscription(subscription) {
    const taskKey = `report-${subscription.id}`;

    if (this.tasks.has(taskKey)) {
      this.tasks.get(taskKey).stop();
    }

    if (!cron.validate(subscription.cronExpression)) {
      logger.error(`Invalid cron expression for subscription ${subscription.id}: ${subscription.cronExpression}`);
      return;
    }

    const task = cron.schedule(
      subscription.cronExpression,
      async () => {
        try {
          await this.executeReportSubscription(subscription);
        } catch (error) {
          logger.error(`Report subscription error ${subscription.id}: ${error.message}`);
        }
      },
      {
        timezone: subscription.timezone || 'Asia/Shanghai',
      }
    );

    this.tasks.set(taskKey, task);
    logger.info(`Scheduled report subscription ${subscription.name} (${subscription.cronExpression})`);
  }

  async executeReportSubscription(subscription) {
    logger.info(`Executing report subscription: ${subscription.name}`);

    await subscription.update({
      lastRunStatus: 'running',
      lastRunAt: new Date(),
    });

    try {
      let report;
      if (subscription.reportType === 'png') {
        report = await reportGenerator.generatePNG(subscription.dashboardId, {
          templateConfig: subscription.templateConfig,
        });
      } else {
        report = await reportGenerator.generatePDF(subscription.dashboardId, {
          coverTitle: subscription.coverTitle || `${subscription.name} - 业务报告`,
          watermarkText: subscription.watermarkText,
          includeChartTitles: subscription.includeChartTitles,
        });
      }

      const expiresAt = new Date();
      expiresAt.setDate(expiresAt.getDate() + config.report.retentionDays);

      const reportHistory = await ReportHistory.create({
        subscriptionId: subscription.id,
        dashboardId: subscription.dashboardId,
        reportType: report.type,
        filePath: report.filePath,
        fileSize: report.fileSize,
        status: 'completed',
        expiresAt,
      });

      if (subscription.recipients && subscription.recipients.length > 0) {
        await this.sendReportEmail(subscription, reportHistory, report);
      }

      await subscription.update({ lastRunStatus: 'success' });
      logger.info(`Report subscription ${subscription.name} completed successfully`);

      return reportHistory;
    } catch (error) {
      logger.error(`Report subscription failed: ${error.message}`);
      await subscription.update({ lastRunStatus: 'failed' });
      throw error;
    }
  }

  async sendReportEmail(subscription, reportHistory, report) {
    const fs = require('fs');
    const subject = `【定期报告】${subscription.coverTitle || subscription.name}`;
    const html = `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>${subscription.coverTitle || subscription.name}</h2>
        <p>您好，您订阅的业务数据报告已生成。</p>
        <p><strong>生成时间：</strong>${new Date().toLocaleString('zh-CN')}</p>
        <p><strong>报告类型：</strong>${report.type.toUpperCase()}</p>
        <p><strong>文件大小：</strong>${(report.fileSize / 1024).toFixed(2)} KB</p>
        <p style="color: #666; font-size: 12px;">此报告由实时业务监控数据看板系统自动发送，报告将在${config.report.retentionDays}天后过期。</p>
      </div>
    `;

    for (const email of subscription.recipients) {
      try {
        const result = await notificationService.sendEmail(
          email,
          subject,
          {
            ruleName: subject,
            metricName: '业务报告',
            currentValue: '',
            threshold: '',
            triggeredAt: new Date().toLocaleString('zh-CN'),
            dimensions: null,
            dashboardUrl: `${config.frontendUrl}/dashboards/${subscription.dashboardId}`,
          }
        );

        if (result.success) {
          logger.info(`Report email sent to ${email}`);
        }
      } catch (error) {
        logger.error(`Failed to send report email to ${email}: ${error.message}`);
      }
    }
  }

  startReportCleanup() {
    const task = cron.schedule('0 1 * * *', async () => {
      try {
        const count = await reportGenerator.cleanupExpiredReports();
        logger.info(`Report cleanup: removed ${count} expired reports`);
      } catch (error) {
        logger.error(`Report cleanup error: ${error.message}`);
      }
    });

    this.tasks.set('report-cleanup', task);
    logger.info('Report cleanup scheduler started (daily at 1 AM)');
  }

  stop() {
    for (const [key, task] of this.tasks) {
      task.stop();
    }
    this.tasks.clear();
    this.running = false;
    logger.info('Scheduler service stopped');
  }

  restartReportSubscription(subscriptionId) {
    const taskKey = `report-${subscriptionId}`;
    if (this.tasks.has(taskKey)) {
      this.tasks.get(taskKey).stop();
      this.tasks.delete(taskKey);
    }

    return ReportSubscription.findByPk(subscriptionId).then((sub) => {
      if (sub && sub.isEnabled) {
        this.scheduleReportSubscription(sub);
      }
    });
  }
}

module.exports = new SchedulerService();
