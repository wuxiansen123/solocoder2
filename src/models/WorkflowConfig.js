const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowConfig = sequelize.define('WorkflowConfig', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organization_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  name: {
    type: DataTypes.STRING(200),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  project_type: {
    type: DataTypes.STRING(50),
    allowNull: false,
    defaultValue: 'default'
  },
  is_default: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'workflow_configs',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['project_type'] },
    { fields: ['is_default'] },
    { fields: ['is_active'] },
    { fields: ['organization_id', 'project_type', 'name'], unique: true }
  ]
});

module.exports = WorkflowConfig;
