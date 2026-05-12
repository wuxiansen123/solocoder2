const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowInstance = sequelize.define('WorkflowInstance', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  task_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  workflow_config_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  workflow_version_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  current_state_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true
  },
  started_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  status: {
    type: DataTypes.ENUM('active', 'completed', 'cancelled', 'suspended'),
    allowNull: false,
    defaultValue: 'active'
  },
  metadata: {
    type: DataTypes.JSONB,
    allowNull: true,
    defaultValue: {}
  }
}, {
  tableName: 'workflow_instances',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['task_id'] },
    { fields: ['workflow_config_id'] },
    { fields: ['status'] },
    { fields: ['created_by'] }
  ]
});

module.exports = WorkflowInstance;
