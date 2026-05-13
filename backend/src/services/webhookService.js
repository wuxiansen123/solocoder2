const crypto = require('crypto');
const axios = require('axios');
const { Form, Submission, WebhookLog } = require('../models');
const logger = require('../utils/logger');

const RETRY_DELAYS = [30000, 60000, 120000];
const MAX_RETRIES = 3;

const generateSignature = (payload, secret) => {
  if (!secret) return null;
  const hmac = crypto.createHmac('sha256', secret);
  hmac.update(JSON.stringify(payload));
  return hmac.digest('hex');
};

const executeWebhook = async (webhook, eventType, data, submissionId, formId) => {
  const startTime = Date.now();

  const log = await WebhookLog.create({
    formId,
    webhookIndex: webhook.index || 0,
    eventType,
    submissionId,
    url: webhook.url,
    requestHeaders: webhook.headers || {},
    requestBody: data,
    status: 'pending',
    retryCount: 0,
  });

  const payload = {
    event: eventType,
    timestamp: new Date().toISOString(),
    formId,
    submissionId,
    data,
  };

  let lastError = null;
  let response = null;

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      const signature = generateSignature(payload, webhook.secret);

      const headers = {
        'Content-Type': 'application/json',
        ...(webhook.headers || {}),
      };

      if (signature) {
        headers['X-Webhook-Signature'] = signature;
      }

      if (attempt > 0) {
        headers['X-Webhook-Retry'] = attempt.toString();
      }

      response = await axios.post(webhook.url, payload, {
        headers,
        timeout: 10000,
      });

      const responseTime = Date.now() - startTime;

      await log.update({
        status: 'success',
        responseStatus: response.status,
        responseBody: typeof response.data === 'string'
          ? response.data
          : JSON.stringify(response.data),
        responseTimeMs: responseTime,
        lastAttemptAt: new Date(),
      });

      logger.info(`Webhook delivered: ${webhook.url} (${eventType})`);
      return { success: true, response };

    } catch (error) {
      lastError = error;

      if (attempt < MAX_RETRIES) {
        const delay = RETRY_DELAYS[attempt] || RETRY_DELAYS[MAX_RETRIES - 1];

        await log.update({
          status: 'retrying',
          retryCount: attempt + 1,
          lastAttemptAt: new Date(),
        });

        logger.warn(`Webhook retry ${attempt + 1} for ${webhook.url} in ${delay}ms`);
        await new Promise((resolve) => setTimeout(resolve, delay));
      }
    }
  }

  const responseTime = Date.now() - startTime;

  await log.update({
    status: 'failed',
    responseStatus: lastError?.response?.status || null,
    responseBody: lastError?.response?.data
      ? (typeof lastError.response.data === 'string'
          ? lastError.response.data
          : JSON.stringify(lastError.response.data))
      : null,
    responseTimeMs: responseTime,
    errorMessage: lastError?.message || 'Unknown error',
    retryCount: MAX_RETRIES,
    lastAttemptAt: new Date(),
  });

  logger.error(`Webhook failed after ${MAX_RETRIES} retries: ${webhook.url}`);
  return { success: false, error: lastError };
};

const triggerWebhooks = async (formId, eventType, data, submissionId) => {
  try {
    const form = await Form.findByPk(formId);
    if (!form || !form.webhooks || !Array.isArray(form.webhooks)) {
      return [];
    }

    const relevantWebhooks = form.webhooks.filter(
      (webhook) =>
        webhook.url &&
        webhook.enabled !== false &&
        (!webhook.events || webhook.events.includes(eventType))
    );

    if (relevantWebhooks.length === 0) {
      return [];
    }

    const results = await Promise.all(
      relevantWebhooks.map((webhook, index) =>
        executeWebhook(
          { ...webhook, index },
          eventType,
          data,
          submissionId,
          formId
        )
      )
    );

    return results;
  } catch (error) {
    logger.error('Error triggering webhooks:', error);
    return [];
  }
};

const getWebhookLogs = async (formId, options = {}) => {
  const { page = 1, limit = 20, status, eventType } = options;
  const offset = (page - 1) * limit;

  const whereClause = { formId };
  if (status) whereClause.status = status;
  if (eventType) whereClause.eventType = eventType;

  const { count, rows } = await WebhookLog.findAndCountAll({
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
  generateSignature,
  executeWebhook,
  triggerWebhooks,
  getWebhookLogs,
};
