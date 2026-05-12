const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const ProjectHealthSnapshot = sequelize.define('ProjectHealthSnapshot', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  project_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  overall_score: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  progress_score: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  quality_score: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  risk_score: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  budget_score: {
    type: DataTypes.INTEGER,
    allowNull: false
  },
  details: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: {}
  }
}, {
  tableName: 'project_health_snapshots',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['project_id'] },
    { fields: ['created_at'] }
  ]
});

module.exports = ProjectHealthSnapshot;
