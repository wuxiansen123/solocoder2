const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowVersion = sequelize.define('WorkflowVersion', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  workflow_config_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  version_number: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  snapshot: {
    type: DataTypes.JSONB,
    allowNull: false
  },
  change_description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'workflow_versions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['workflow_config_id'] },
    { fields: ['is_active'] },
    { fields: ['workflow_config_id', 'version_number'], unique: true }
  ]
});

module.exports = WorkflowVersion;
