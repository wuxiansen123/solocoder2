const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AlertEvent = sequelize.define(
  'AlertEvent',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    alertRuleId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'alert_rule_id',
    },
    triggerValue: {
      type: DataTypes.DECIMAL,
      allowNull: false,
      field: 'trigger_value',
    },
    thresholdValue: {
      type: DataTypes.DECIMAL,
      allowNull: false,
      field: 'threshold_value',
    },
    comparison: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    metricContext: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'metric_context',
    },
    dimensionValues: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'dimension_values',
    },
    status: {
      type: DataTypes.STRING(20),
      defaultValue: 'firing',
      validate: {
        isIn: [['firing', 'resolved', 'acknowledged']],
      },
    },
    acknowledgedBy: {
      type: DataTypes.UUID,
      field: 'acknowledged_by',
    },
    acknowledgedAt: {
      type: DataTypes.DATE,
      field: 'acknowledged_at',
    },
    resolvedAt: {
      type: DataTypes.DATE,
      field: 'resolved_at',
    },
    notificationStatus: {
      type: DataTypes.STRING(20),
      defaultValue: 'pending',
      field: 'notification_status',
      validate: {
        isIn: [['pending', 'sent', 'failed', 'partially_failed']],
      },
    },
    notificationError: {
      type: DataTypes.TEXT,
      field: 'notification_error',
    },
    notificationAttempts: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'notification_attempts',
    },
    triggeredAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'triggered_at',
    },
  },
  {
    tableName: 'alert_events',
    timestamps: true,
    updatedAt: false,
    underscored: false,
  }
);

module.exports = AlertEvent;
