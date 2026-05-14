const nodemailer = require('nodemailer');
const axios = require('axios');
const handlebars = require('handlebars');
const config = require('../config');
const logger = require('../utils/logger');

const emailTemplateHtml = `
<!DOCTYPE html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8">
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 20px; color: #374151; }
    .container { max-width: 600px; margin: 0 auto; background: #fff; border-radius: 8px; box-shadow: 0 4px 6px rgba(0,0,0,0.1); }
    .header { background: #ef4444; color: white; padding: 20px; border-radius: 8px 8px 0 0; }
    .content { padding: 24px; }
    .metric-card { background: #f9fafb; padding: 16px; border-radius: 6px; margin: 12px 0; }
    .value { font-size: 24px; font-weight: bold; color: #ef4444; }
    .label { color: #6b7280; font-size: 14px; }
    .button { display: inline-block; background: #3b82f6; color: white; padding: 12px 24px; text-decoration: none; border-radius: 6px; margin-top: 16px; }
    .footer { color: #9ca3af; font-size: 12px; text-align: center; padding: 20px; }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <h2>⚠️ 业务监控告警</h2>
    </div>
    <div class="content">
      <p><strong>{{ruleName}}</strong> 规则已触发告警</p>
      
      <div class="metric-card">
        <div class="label">指标名称</div>
        <div>{{metricName}}</div>
      </div>
      
      <div class="metric-card">
        <div class="label">当前值</div>
        <div class="value">{{currentValue}}</div>
      </div>
      
      <div class="metric-card">
        <div class="label">阈值</div>
        <div>{{threshold}}</div>
      </div>
      
      <div class="metric-card">
        <div class="label">触发时间</div>
        <div>{{triggeredAt}}</div>
      </div>
      
      {{#if dimensions}}
      <div class="metric-card">
        <div class="label">维度信息</div>
        <div>{{dimensions}}</div>
      </div>
      {{/if}}
      
      <a href="{{dashboardUrl}}" class="button">查看详情</a>
    </div>
    <div class="footer">
      这是系统自动发送的告警邮件，请勿直接回复
    </div>
  </div>
</body>
</html>
`;

let transporter = null;

function getTransporter() {
  if (!transporter && config.smtp.host) {
    transporter = nodemailer.createTransport({
      host: config.smtp.host,
      port: config.smtp.port,
      secure: config.smtp.secure,
      auth: {
        user: config.smtp.user,
        pass: config.smtp.password,
      },
    });
  }
  return transporter;
}

async function sendEmail(to, subject, data) {
  const mailer = getTransporter();
  if (!mailer) {
    logger.warn('SMTP not configured, skipping email notification');
    return { success: false, error: 'SMTP not configured' };
  }

  const template = handlebars.compile(emailTemplateHtml);
  const html = template(data);

  try {
    const info = await mailer.sendMail({
      from: config.smtp.from,
      to: Array.isArray(to) ? to.join(',') : to,
      subject,
      html,
    });
    logger.info(`Email sent to ${to}: ${info.messageId}`);
    return { success: true, messageId: info.messageId };
  } catch (error) {
    logger.error(`Failed to send email: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function sendWebhook(url, payload) {
  try {
    const response = await axios.post(url, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
    });
    logger.info(`Webhook sent to ${url}: status ${response.status}`);
    return { success: true, status: response.status };
  } catch (error) {
    logger.error(`Failed to send webhook: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function sendDingTalk(webhookUrl, data) {
  const payload = {
    msgtype: 'markdown',
    markdown: {
      title: `【告警】${data.ruleName}`,
      text: `### ⚠️ 业务监控告警\n\n**规则名称**: ${data.ruleName}\n\n**指标**: ${data.metricName}\n\n**当前值**: <font color=\"#ff0000\">${data.currentValue}</font>\n\n**阈值**: ${data.threshold}\n\n**触发时间**: ${data.triggeredAt}\n\n${data.dimensions ? `**维度**: ${data.dimensions}\n\n` : ''}[查看详情](${data.dashboardUrl})`,
    },
  };

  try {
    const response = await axios.post(webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
    });
    if (response.data.errcode === 0) {
      logger.info(`DingTalk notification sent`);
      return { success: true };
    }
    return { success: false, error: response.data.errmsg };
  } catch (error) {
    logger.error(`Failed to send DingTalk: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function sendWechatRobot(webhookUrl, data) {
  const payload = {
    msgtype: 'markdown',
    markdown: {
      content: `### ⚠️ 业务监控告警\n\n**规则名称**: ${data.ruleName}\n\n**指标**: ${data.metricName}\n\n**当前值**: <font color=\"warning\">${data.currentValue}</font>\n\n**阈值**: ${data.threshold}\n\n**触发时间**: ${data.triggeredAt}\n\n${data.dimensions ? `**维度**: ${data.dimensions}\n\n` : ''}[查看详情](${data.dashboardUrl})`,
    },
  };

  try {
    const response = await axios.post(webhookUrl, payload, {
      headers: { 'Content-Type': 'application/json' },
      timeout: 10000,
    });
    if (response.data.errcode === 0) {
      logger.info(`WeChat Robot notification sent`);
      return { success: true };
    }
    return { success: false, error: response.data.errmsg };
  } catch (error) {
    logger.error(`Failed to send WeChat Robot: ${error.message}`);
    return { success: false, error: error.message };
  }
}

async function sendWithRetry(fn, args, maxRetries = 3, delay = 30000) {
  let lastError;
  for (let i = 0; i < maxRetries; i++) {
    const result = await fn(...args);
    if (result.success) {
      return result;
    }
    lastError = result.error;
    if (i < maxRetries - 1) {
      logger.warn(`Notification attempt ${i + 1} failed, retrying in ${delay}ms...`);
      await new Promise((r) => setTimeout(r, delay));
    }
  }
  return { success: false, error: lastError, attempts: maxRetries };
}

module.exports = {
  sendEmail,
  sendWebhook,
  sendDingTalk,
  sendWechatRobot,
  sendWithRetry,
  emailTemplateHtml,
};
