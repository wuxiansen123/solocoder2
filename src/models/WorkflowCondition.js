const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const WorkflowCondition = sequelize.define('WorkflowCondition', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  transition_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  condition_type: {
    type: DataTypes.ENUM(
      'all_subtasks_completed',
      'field_equals',
      'field_greater_than',
      'field_less_than',
      'custom_expression',
      'user_in_role',
      'dependency_completed'
    ),
    allowNull: false
  },
  field_name: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  expected_value: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  expression: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  error_message: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  }
}, {
  tableName: 'workflow_conditions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['transition_id'] },
    { fields: ['condition_type'] }
  ]
});

module.exports = WorkflowCondition;
