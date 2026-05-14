const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReportHistory = sequelize.define(
  'ReportHistory',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    subscriptionId: {
      type: DataTypes.UUID,
      field: 'subscription_id',
    },
    dashboardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'dashboard_id',
    },
    reportType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'report_type',
      validate: {
        isIn: [['pdf', 'png', 'html']],
      },
    },
    filePath: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'file_path',
    },
    fileSize: {
      type: DataTypes.INTEGER,
      field: 'file_size',
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'completed',
      validate: {
        isIn: [['pending', 'generating', 'completed', 'failed', 'expired']],
      },
    },
    generatedBy: {
      type: DataTypes.UUID,
      field: 'generated_by',
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'expires_at',
    },
    downloadedCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'downloaded_count',
    },
  },
  {
    tableName: 'report_history',
    timestamps: true,
    updatedAt: false,
    underscored: false,
  }
);

module.exports = ReportHistory;
