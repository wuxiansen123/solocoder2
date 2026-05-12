const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DependencyNotification = sequelize.define('DependencyNotification', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  triggering_task_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  affected_task_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  notification_type: {
    type: DataTypes.ENUM('delay', 'completed', 'priority_changed', 'removed'),
    allowNull: false
  },
  message: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  sent_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'dependency_notifications',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['triggering_task_id'] },
    { fields: ['affected_task_id'] },
    { fields: ['notification_type'] }
  ]
});

module.exports = DependencyNotification;
