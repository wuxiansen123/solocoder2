const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReportSubscription = sequelize.define(
  'ReportSubscription',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    dashboardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'dashboard_id',
    },
    chartIds: {
      type: DataTypes.ARRAY(DataTypes.UUID),
      defaultValue: [],
      field: 'chart_ids',
    },
    cronExpression: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'cron_expression',
    },
    timezone: {
      type: DataTypes.STRING(50),
      defaultValue: 'Asia/Shanghai',
    },
    recipients: {
      type: DataTypes.ARRAY(DataTypes.TEXT),
      defaultValue: [],
    },
    reportType: {
      type: DataTypes.STRING(20),
      defaultValue: 'pdf',
      field: 'report_type',
      validate: {
        isIn: [['pdf', 'png', 'html']],
      },
    },
    templateConfig: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'template_config',
    },
    coverTitle: {
      type: DataTypes.STRING(200),
      field: 'cover_title',
    },
    watermarkText: {
      type: DataTypes.STRING(100),
      field: 'watermark_text',
    },
    includeChartTitles: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'include_chart_titles',
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_enabled',
    },
    lastRunAt: {
      type: DataTypes.DATE,
      field: 'last_run_at',
    },
    lastRunStatus: {
      type: DataTypes.STRING(20),
      defaultValue: 'pending',
      field: 'last_run_status',
      validate: {
        isIn: [['pending', 'success', 'failed', 'running']],
      },
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'report_subscriptions',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = ReportSubscription;
