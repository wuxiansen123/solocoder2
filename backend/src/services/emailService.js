const nodemailer = require('nodemailer');
const { EmailLog } = require('../models');
const logger = require('../utils/logger');
require('dotenv').config();

const MAX_RETRIES = 3;
const RETRY_DELAYS = [1000, 5000, 15000];

const getTransporter = () => {
  if (!process.env.SMTP_HOST) {
    logger.warn('SMTP not configured, email will be logged to console');
    return null;
  }

  return nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: parseInt(process.env.SMTP_PORT) || 587,
    secure: process.env.SMTP_SECURE === 'true',
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASSWORD,
    },
  });
};

const formatTemplate = (template, variables = {}) => {
  if (!template) return '';

  let result = template;

  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`\\{\\{${key}\\}\\}`, 'g');
    result = result.replace(regex, value ?? '');
  }

  return result;
};

const buildEmailVariables = (form, submission, additionalVars = {}) => {
  const variables = {
    form_title: form?.title || '',
    form_id: form?.id || '',
    submitted_at: submission?.created_at
      ? new Date(submission.created_at).toLocaleString()
      : '',
    submission_id: submission?.id || '',
    submitter_email: additionalVars.submitterEmail || '',
    submitter_name: additionalVars.submitterName || '',
    ...additionalVars,
  };

  if (submission?.data) {
    for (const [key, value] of Object.entries(submission.data)) {
      const fieldKey = `field_${key}`;
      variables[fieldKey] =
        typeof value === 'object' ? JSON.stringify(value) : String(value ?? '');
    }
  }

  return variables;
};

const sendEmail = async (
  to,
  subject,
  body,
  options = {}
) => {
  const {
    from = process.env.SMTP_FROM || 'no-reply@formbuilder.com',
    cc,
    bcc,
    attachments,
    formId,
    submissionId,
    userId,
    templateType,
  } = options;

  const transporter = getTransporter();

  const emailLog = await EmailLog.create({
    formId,
    submissionId,
    userId,
    recipientEmail: to,
    subject,
    templateType,
    status: 'queued',
  });

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      if (transporter) {
        const mailOptions = {
          from,
          to,
          cc,
          bcc,
          subject,
          html: body,
          attachments,
        };

        const info = await transporter.sendMail(mailOptions);
        logger.info(`Email sent to ${to}: ${info.messageId}`);

        await emailLog.update({
          status: 'sent',
          retryCount: attempt,
          sentAt: new Date(),
        });

        return { success: true, messageId: info.messageId };
      } else {
        logger.info(`[Mock Email] To: ${to}, Subject: ${subject}`);
        logger.info(`[Mock Email] Body: ${body.substring(0, 200)}...`);

        await emailLog.update({
          status: 'sent',
          retryCount: attempt,
          sentAt: new Date(),
        });

        return { success: true, mock: true };
      }
    } catch (error) {
      logger.error(`Email send failed (attempt ${attempt + 1}):`, error.message);

      if (attempt === MAX_RETRIES) {
        await emailLog.update({
          status: 'failed',
          retryCount: attempt + 1,
          errorMessage: error.message,
        });
        return { success: false, error: error.message };
      }

      await emailLog.update({
        status: 'retrying',
        retryCount: attempt + 1,
      });

      const delay = RETRY_DELAYS[attempt] || RETRY_DELAYS[MAX_RETRIES - 1];
      await new Promise((resolve) => setTimeout(resolve, delay));
    }
  }

  return { success: false, error: 'Max retries exceeded' };
};

const sendNotificationEmail = async (
  form,
  submission,
  notificationConfig,
  additionalVars = {}
) => {
  try {
    if (!notificationConfig?.enabled) {
      return { success: false, reason: 'notification disabled' };
    }

    const variables = buildEmailVariables(form, submission, additionalVars);

    const defaultSubject = `新表单提交 - ${form.title}`;
    const defaultBody = `
      <h3>新表单提交通知</h3>
      <p>表单: <strong>{{form_title}}</strong></p>
      <p>提交时间: {{submitted_at}}</p>
      <p>提交ID: {{submission_id}}</p>
      <hr>
      <p>请登录系统查看详细信息。</p>
    `;

    const subject = formatTemplate(notificationConfig.subjectTemplate || defaultSubject, variables);
    const body = formatTemplate(notificationConfig.bodyTemplate || defaultBody, variables);

    let recipients = [];

    if (notificationConfig.email_field && submission.data?.[notificationConfig.email_field]) {
      recipients.push(submission.data[notificationConfig.email_field]);
    }

    if (notificationConfig.additionalEmails?.length > 0) {
      recipients.push(...notificationConfig.additionalEmails);
    }

    if (recipients.length === 0) {
      return { success: false, reason: 'no recipients' };
    }

    const results = [];
    for (const recipient of recipients) {
      if (recipient) {
        const result = await sendEmail(recipient, subject, body, {
          formId: form.id,
          submissionId: submission.id,
          templateType: 'notification',
        });
        results.push({ recipient, ...result });
      }
    }

    return { success: true, results };
  } catch (error) {
    logger.error('Failed to send notification email:', error);
    return { success: false, error: error.message };
  }
};

const sendConfirmationEmail = async (
  form,
  submission,
  confirmationConfig,
  additionalVars = {}
) => {
  try {
    if (!confirmationConfig?.enabled) {
      return { success: false, reason: 'confirmation disabled' };
    }

    const variables = buildEmailVariables(form, submission, additionalVars);

    let recipientEmail = null;
    if (confirmationConfig.email_field && submission.data?.[confirmationConfig.email_field]) {
      recipientEmail = submission.data[confirmationConfig.email_field];
    } else if (additionalVars.submitterEmail) {
      recipientEmail = additionalVars.submitterEmail;
    }

    if (!recipientEmail) {
      return { success: false, reason: 'no recipient email' };
    }

    const defaultSubject = `感谢您的提交 - ${form.title}`;
    const defaultBody = `
      <h3>感谢您的提交</h3>
      <p>表单: <strong>{{form_title}}</strong></p>
      <p>提交时间: {{submitted_at}}</p>
      <p>提交ID: {{submission_id}}</p>
      <hr>
      <p>如果您需要修改提交内容，请联系表单管理员。</p>
    `;

    const subject = formatTemplate(confirmationConfig.subjectTemplate || defaultSubject, variables);
    const body = formatTemplate(confirmationConfig.bodyTemplate || defaultBody, variables);

    const result = await sendEmail(recipientEmail, subject, body, {
      formId: form.id,
      submissionId: submission.id,
      templateType: 'confirmation',
    });

    return { success: true, result };
  } catch (error) {
    logger.error('Failed to send confirmation email:', error);
    return { success: false, error: error.message };
  }
};

const getEmailLogs = async (options = {}) => {
  const {
    formId,
    submissionId,
    status,
    page = 1,
    limit = 20,
  } = options;

  const offset = (page - 1) * limit;
  const whereClause = {};

  if (formId) whereClause.formId = formId;
  if (submissionId) whereClause.submissionId = submissionId;
  if (status) whereClause.status = status;

  const { count, rows } = await EmailLog.findAndCountAll({
    where: whereClause,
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
  getTransporter,
  formatTemplate,
  buildEmailVariables,
  sendEmail,
  sendNotificationEmail,
  sendConfirmationEmail,
  getEmailLogs,
};
