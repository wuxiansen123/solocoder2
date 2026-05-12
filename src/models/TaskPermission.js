const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const TaskPermission = sequelize.define('TaskPermission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  task_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  permission_type: {
    type: DataTypes.ENUM('creator', 'assignee', 'follower', 'custom'),
    allowNull: false
  },
  permissions: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {
      view: true,
      comment: false,
      edit: false,
      change_status: false,
      delete: false
    }
  }
}, {
  tableName: 'task_permissions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['task_id'] },
    { fields: ['user_id'] },
    { fields: ['permission_type'] },
    { fields: ['task_id', 'user_id', 'permission_type'], unique: true }
  ]
});

module.exports = TaskPermission;
