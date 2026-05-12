const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowAction = sequelize.define('WorkflowAction', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  transition_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  action_type: {
    type: DataTypes.ENUM(
      'assign_user',
      'assign_role',
      'set_field',
      'send_notification',
      'create_activity',
      'webhook',
      'set_due_date',
      'set_priority'
    ),
    allowNull: false
  },
  action_config: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'workflow_actions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['transition_id'] },
    { fields: ['action_type'] }
  ]
});

module.exports = WorkflowAction;
