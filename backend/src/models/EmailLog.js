const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class EmailLog extends Model {}

EmailLog.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    formId: {
      type: DataTypes.UUID,
      field: 'form_id',
    },
    submissionId: {
      type: DataTypes.UUID,
      field: 'submission_id',
    },
    userId: {
      type: DataTypes.UUID,
      field: 'user_id',
    },
    recipientEmail: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'recipient_email',
    },
    subject: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    templateType: {
      type: DataTypes.STRING(50),
      field: 'template_type',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['sent', 'failed', 'queued', 'retrying']],
      },
    },
    retryCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'retry_count',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      field: 'error_message',
    },
    sentAt: {
      type: DataTypes.DATE,
      field: 'sent_at',
    },
  },
  {
    sequelize,
    modelName: 'EmailLog',
    tableName: 'email_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

module.exports = EmailLog;
