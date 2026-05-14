const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AlertRule = sequelize.define(
  'AlertRule',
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
    description: {
      type: DataTypes.TEXT,
    },
    dataSourceId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'data_source_id',
    },
    chartId: {
      type: DataTypes.UUID,
      field: 'chart_id',
    },
    dashboardId: {
      type: DataTypes.UUID,
      field: 'dashboard_id',
    },
    sqlQuery: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'sql_query',
    },
    variableValues: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'variable_values',
    },
    metricField: {
      type: DataTypes.STRING(100),
      allowNull: false,
      field: 'metric_field',
    },
    comparison: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['gt', 'gte', 'lt', 'lte', 'eq', 'neq', 'change_gt', 'change_lt', 'change_rate_gt', 'change_rate_lt']],
      },
    },
    thresholdValue: {
      type: DataTypes.DECIMAL,
      allowNull: false,
      field: 'threshold_value',
    },
    thresholdUnit: {
      type: DataTypes.STRING(20),
      defaultValue: 'absolute',
      field: 'threshold_unit',
      validate: {
        isIn: [['absolute', 'percentage']],
      },
    },
    evaluationInterval: {
      type: DataTypes.INTEGER,
      defaultValue: 5,
      field: 'evaluation_interval',
    },
    silencePeriod: {
      type: DataTypes.INTEGER,
      defaultValue: 30,
      field: 'silence_period',
    },
    notificationChannels: {
      type: DataTypes.JSONB,
      defaultValue: [],
      field: 'notification_channels',
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_enabled',
    },
    lastTriggeredAt: {
      type: DataTypes.DATE,
      field: 'last_triggered_at',
    },
    lastEvaluatedAt: {
      type: DataTypes.DATE,
      field: 'last_evaluated_at',
    },
    anomalyDetection: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'anomaly_detection',
    },
    anomalyWindowSize: {
      type: DataTypes.INTEGER,
      defaultValue: 24,
      field: 'anomaly_window_size',
    },
    anomalySensitivity: {
      type: DataTypes.DECIMAL,
      defaultValue: 2.0,
      field: 'anomaly_sensitivity',
    },
    priorityLevel: {
      type: DataTypes.STRING(10),
      defaultValue: 'P1',
      field: 'priority_level',
      validate: {
        isIn: [['P0', 'P1', 'P2']],
      },
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'alert_rules',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = AlertRule;
