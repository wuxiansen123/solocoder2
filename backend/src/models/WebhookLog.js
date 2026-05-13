const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class WebhookLog extends Model {}

WebhookLog.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    formId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'form_id',
    },
    webhookIndex: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'webhook_index',
    },
    eventType: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'event_type',
    },
    submissionId: {
      type: DataTypes.UUID,
      field: 'submission_id',
    },
    url: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    requestHeaders: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'request_headers',
    },
    requestBody: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'request_body',
    },
    responseStatus: {
      type: DataTypes.INTEGER,
      field: 'response_status',
    },
    responseBody: {
      type: DataTypes.TEXT,
      field: 'response_body',
    },
    responseTimeMs: {
      type: DataTypes.INTEGER,
      field: 'response_time_ms',
    },
    retryCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'retry_count',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pending',
      validate: {
        isIn: [['pending', 'success', 'failed', 'retrying']],
      },
    },
    errorMessage: {
      type: DataTypes.TEXT,
      field: 'error_message',
    },
    lastAttemptAt: {
      type: DataTypes.DATE,
      field: 'last_attempt_at',
    },
  },
  {
    sequelize,
    modelName: 'WebhookLog',
    tableName: 'webhook_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

module.exports = WebhookLog;
