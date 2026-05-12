const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowPermission = sequelize.define('WorkflowPermission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  transition_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  permission_type: {
    type: DataTypes.ENUM('role', 'user', 'field'),
    allowNull: false
  },
  role: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  field_name: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  field_value: {
    type: DataTypes.STRING(500),
    allowNull: true
  }
}, {
  tableName: 'workflow_permissions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['transition_id'] },
    { fields: ['permission_type'] },
    { fields: ['role'] },
    { fields: ['user_id'] }
  ]
});

module.exports = WorkflowPermission;
