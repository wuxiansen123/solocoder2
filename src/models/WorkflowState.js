const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowState = sequelize.define('WorkflowState', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  workflow_config_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  state_key: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  state_name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  state_type: {
    type: DataTypes.ENUM('start', 'normal', 'end', 'intermediate'),
    allowNull: false,
    defaultValue: 'normal'
  },
  color: {
    type: DataTypes.STRING(50),
    defaultValue: '#333333'
  },
  icon: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  is_initial: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  is_terminal: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'workflow_states',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['workflow_config_id'] },
    { fields: ['state_type'] },
    { fields: ['workflow_config_id', 'state_key'], unique: true }
  ]
});

module.exports = WorkflowState;
