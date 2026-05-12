const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CriticalPathCache = sequelize.define('CriticalPathCache', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  project_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  critical_tasks: {
    type: DataTypes.JSONB,
    allowNull: false
  },
  total_duration: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  start_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  end_date: {
    type: DataTypes.DATEONLY,
    allowNull: true
  },
  calculated_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: false
  }
}, {
  tableName: 'critical_path_cache',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['project_id'] },
    { fields: ['calculated_at'] },
    { fields: ['expires_at'] }
  ]
});

module.exports = CriticalPathCache;
