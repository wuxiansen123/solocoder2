const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowInstanceHistory = sequelize.define('WorkflowInstanceHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  workflow_instance_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  from_state_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  to_state_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  transition_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  triggered_by: {
    type: DataTypes.UUID,
    allowNull: true
  },
  comment: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  conditions_passed: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  actions_executed: {
    type: DataTypes.JSONB,
    allowNull: true
  }
}, {
  tableName: 'workflow_instance_history',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['workflow_instance_id'] },
    { fields: ['triggered_by'] },
    { fields: ['created_at'] }
  ]
});

module.exports = WorkflowInstanceHistory;
