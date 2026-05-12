const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ProjectActivity = sequelize.define('ProjectActivity', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  project_id: {
    type: DataTypes.UUID,
    allowNull: false,
    references: {
      model: 'projects',
      key: 'id'
    }
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: true,
    references: {
      model: 'users',
      key: 'id'
    }
  },
  action: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  target_type: {
    type: DataTypes.STRING(50),
    allowNull: true
  },
  target_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  old_values: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  new_values: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  details: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  metadata: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  }
}, {
  tableName: 'project_activities',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['project_id'] },
    { fields: ['user_id'] },
    { fields: ['action'] },
    { fields: ['target_type', 'target_id'] },
    { fields: ['created_at'] }
  ]
});

module.exports = ProjectActivity;
