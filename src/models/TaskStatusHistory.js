const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const TaskStatusHistory = sequelize.define('TaskStatusHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  task_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'tasks',
      key: 'id'
    }
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  old_status: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  new_status: {
    type: DataTypes.STRING(20),
    allowNull: false
  },
  comment: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'task_status_history',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['task_id'] },
    { fields: ['user_id'] },
    { fields: ['created_at'] }
  ]
});

module.exports = TaskStatusHistory;
