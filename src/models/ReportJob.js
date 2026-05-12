const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ReportJob = sequelize.define('ReportJob', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organization_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  report_type: {
    type: DataTypes.ENUM('project_summary', 'task_completion', 'team_workload', 'custom'),
    allowNull: false
  },
  filters: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  },
  format: {
    type: DataTypes.ENUM('excel', 'csv'),
    allowNull: false,
    defaultValue: 'excel'
  },
  status: {
    type: DataTypes.ENUM('pending', 'processing', 'completed', 'failed', 'cancelled'),
    allowNull: false,
    defaultValue: 'pending'
  },
  file_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  file_path: {
    type: DataTypes.STRING(500),
    allowNull: true
  },
  error_message: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  started_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  completed_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  expires_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'report_jobs',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['user_id'] },
    { fields: ['status'] },
    { fields: ['report_type'] }
  ]
});

module.exports = ReportJob;
