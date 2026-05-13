const path = require('path');
const fs = require('fs');
const cron = require('node-cron');
const { ScheduledExport, ScheduledExportLog, Form, Submission, User } = require('../models');
const exportService = require('./exportService');
const logger = require('../utils/logger');

const scheduledTasks = new Map();

const getCronExpression = (frequency, config = {}) => {
  switch (frequency) {
    case 'daily':
      return `0 ${config.minute || 0} ${config.hour || 0} * * *`;
    
    case 'weekly':
      const dayOfWeek = config.dayOfWeek ?? 1;
      return `0 ${config.minute || 0} ${config.hour || 0} * * ${dayOfWeek}`;
    
    case 'monthly':
      const dayOfMonth = config.dayOfMonth ?? 1;
      return `0 ${config.minute || 0} ${config.hour || 0} ${dayOfMonth} * *`;
    
    case 'custom':
      return config.cronExpression || '0 0 * * *';
    
    default:
      return '0 0 * * *';
  }
};

const executeExport = async (exportConfig) => {
  const startTime = new Date();
  let log = null;

  try {
    logger.info(`Starting scheduled export: ${exportConfig.name} (${exportConfig.id})`);

    log = await ScheduledExportLog.create({
      exportId: exportConfig.id,
      status: 'running',
      startedAt: startTime,
    });

    const form = await Form.findByPk(exportConfig.formId);
    if (!form) {
      throw new Error('Form not found');
    }

    const {
      startDate,
      endDate,
      includeApprovedOnly = true,
    } = exportConfig.filters || {};

    const whereClause = { formId: exportConfig.formId };

    if (startDate) {
      whereClause.created_at = {
        ...whereClause.created_at,
        [Submission.sequelize.Op.gte]: new Date(startDate),
      };
    }

    if (endDate) {
      whereClause.created_at = {
        ...whereClause.created_at,
        [Submission.sequelize.Op.lte]: new Date(endDate),
      };
    }

    if (includeApprovedOnly) {
      whereClause.approvalStatus = 'approved';
    }

    const submissions = await Submission.findAll({
      where: whereClause,
      order: [['created_at', 'DESC']],
    });

    const result = await exportService.exportSubmissionsToCsv(
      exportConfig.formId,
      submissions.map((s) => s.toJSON())
    );

    const recordCount = submissions.length;

    await log.update({
      status: 'success',
      recordCount,
      fileUrl: result.fileUrl,
      finishedAt: new Date(),
    });

    const destination = exportConfig.destinationConfig || {};

    if (exportConfig.destinationType === 'email') {
      await sendExportEmail(
        destination.emails,
        exportConfig,
        result.fileUrl,
        recordCount
      );
    }

    await exportConfig.update({
      lastRunAt: new Date(),
    });

    logger.info(`Scheduled export completed: ${exportConfig.name}`);
    return { success: true, recordCount, fileUrl: result.fileUrl };

  } catch (error) {
    logger.error(`Scheduled export failed: ${error.message}`, error);

    if (log) {
      await log.update({
        status: 'failed',
        errorMessage: error.message,
        finishedAt: new Date(),
      });
    }

    return { success: false, error: error.message };
  }
};

const sendExportEmail = async (emails, exportConfig, fileUrl, recordCount) => {
  try {
    const emailService = require('./emailService');

    const subject = `数据导出完成: ${exportConfig.name}`;
    const body = `
      <h3>数据导出完成</h3>
      <p>报表: ${exportConfig.name}</p>
      <p>记录数: ${recordCount}</p>
      <p>
        下载链接:
        <a href="${process.env.FRONTEND_URL || ''}${fileUrl}">
          点击下载
        </a>
      </p>
      <p>此链接有效期为7天</p>
    `;

    const emailList = Array.isArray(emails) ? emails : [emails];

    for (const email of emailList) {
      if (email) {
        await emailService.sendEmail(email, subject, body);
      }
    }

    logger.info(`Export email sent to: ${emailList.join(', ')}`);
  } catch (error) {
    logger.error('Failed to send export email:', error);
  }
};

const createScheduledExport = async (formId, userId, config) => {
  const exportConfig = await ScheduledExport.create({
    formId,
    createdBy: userId,
    name: config.name,
    description: config.description,
    exportType: config.exportType || 'csv',
    frequency: config.frequency || 'daily',
    scheduleConfig: config.scheduleConfig || {},
    destinationType: config.destinationType || 'email',
    destinationConfig: config.destinationConfig || {},
    filters: config.filters || {},
    isEnabled: config.isEnabled !== false,
  });

  if (config.isEnabled !== false) {
    scheduleExportTask(exportConfig);
  }

  return exportConfig;
};

const updateScheduledExport = async (exportId, userId, updates) => {
  const exportConfig = await ScheduledExport.findByPk(exportId);
  if (!exportConfig) {
    throw new Error('Scheduled export not found');
  }

  if (exportConfig.createdBy !== userId) {
    throw new Error('Not authorized to update this export');
  }

  await unscheduleExportTask(exportId);

  await exportConfig.update(updates);

  if (updates.isEnabled !== false) {
    scheduleExportTask(exportConfig);
  }

  return exportConfig;
};

const deleteScheduledExport = async (exportId, userId) => {
  const exportConfig = await ScheduledExport.findByPk(exportId);
  if (!exportConfig) {
    throw new Error('Scheduled export not found');
  }

  if (exportConfig.createdBy !== userId) {
    throw new Error('Not authorized to delete this export');
  }

  await unscheduleExportTask(exportId);
  await exportConfig.destroy();

  return { success: true };
};

const scheduleExportTask = (exportConfig) => {
  try {
    const cronExpression = getCronExpression(
      exportConfig.frequency,
      exportConfig.scheduleConfig
    );

    if (!cron.validate(cronExpression)) {
      logger.error(`Invalid cron expression: ${cronExpression}`);
      return false;
    }

    unscheduleExportTask(exportConfig.id);

    const task = cron.schedule(cronExpression, async () => {
      await executeExport(exportConfig);
    });

    scheduledTasks.set(exportConfig.id, task);
    logger.info(`Scheduled export task: ${exportConfig.name} (${cronExpression})`);
    return true;

  } catch (error) {
    logger.error(`Failed to schedule export: ${error.message}`);
    return false;
  }
};

const unscheduleExportTask = (exportId) => {
  const task = scheduledTasks.get(exportId);
  if (task) {
    task.stop();
    scheduledTasks.delete(exportId);
    logger.info(`Unscheduled export task: ${exportId}`);
    return true;
  }
  return false;
};

const initializeScheduledTasks = async () => {
  try {
    const enabledExports = await ScheduledExport.findAll({
      where: { isEnabled: true },
    });

    for (const exportConfig of enabledExports) {
      scheduleExportTask(exportConfig);
    }

    logger.info(`Initialized ${enabledExports.length} scheduled export tasks`);
  } catch (error) {
    logger.error('Failed to initialize scheduled tasks:', error);
  }
};

const runExportNow = async (exportId, userId) => {
  const exportConfig = await ScheduledExport.findByPk(exportId);
  if (!exportConfig) {
    throw new Error('Scheduled export not found');
  }

  return executeExport(exportConfig);
};

const getExportLogs = async (exportId, options = {}) => {
  const { page = 1, limit = 20 } = options;
  const offset = (page - 1) * limit;

  const { count, rows } = await ScheduledExportLog.findAndCountAll({
    where: { exportId },
    order: [['created_at', 'DESC']],
    offset,
    limit,
  });

  return {
    logs: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

module.exports = {
  createScheduledExport,
  updateScheduledExport,
  deleteScheduledExport,
  scheduleExportTask,
  unscheduleExportTask,
  initializeScheduledTasks,
  runExportNow,
  getExportLogs,
  executeExport,
  getCronExpression,
};
