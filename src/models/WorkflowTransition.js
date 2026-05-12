const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowTransition = sequelize.define('WorkflowTransition', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  workflow_config_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  from_state_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  to_state_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  transition_name: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  transition_key: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'workflow_transitions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['workflow_config_id'] },
    { fields: ['from_state_id'] },
    { fields: ['to_state_id'] },
    { fields: ['workflow_config_id', 'from_state_id', 'to_state_id'], unique: true }
  ]
});

module.exports = WorkflowTransition;
