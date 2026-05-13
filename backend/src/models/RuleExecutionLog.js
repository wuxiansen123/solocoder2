const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const RuleExecutionLog = sequelize.define('RuleExecutionLog', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  ruleId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'rule_id',
    references: {
      model: 'automation_rules',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  triggerEvent: {
    type: DataTypes.STRING(50),
    allowNull: false,
    field: 'trigger_event',
  },
  targetType: {
    type: DataTypes.STRING(50),
    allowNull: false,
    field: 'target_type',
  },
  targetId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'target_id',
  },
  matchedConditions: {
    type: DataTypes.JSONB,
    field: 'matched_conditions',
  },
  executedActions: {
    type: DataTypes.JSONB,
    field: 'executed_actions',
  },
  status: {
    type: DataTypes.STRING(20),
    defaultValue: 'success',
    validate: {
      isIn: [['success', 'failed', 'partial', 'skipped']],
    },
  },
  errorMessage: {
    type: DataTypes.TEXT,
    field: 'error_message',
  },
  executedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'executed_at',
  },
  executionTimeMs: {
    type: DataTypes.INTEGER,
    field: 'execution_time_ms',
  },
}, {
  tableName: 'rule_execution_logs',
  timestamps: false,
  indexes: [
    { fields: ['rule_id'] },
    { fields: ['target_type', 'target_id'] },
    { fields: ['executed_at'] },
    { fields: ['status'] },
  ],
});

module.exports = RuleExecutionLog;
