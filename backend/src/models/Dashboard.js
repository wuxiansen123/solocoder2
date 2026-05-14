const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Dashboard = sequelize.define(
  'Dashboard',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    layout: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    refreshInterval: {
      type: DataTypes.INTEGER,
      defaultValue: 60000,
      field: 'refresh_interval',
    },
    isPublic: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_public',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
    teamId: {
      type: DataTypes.UUID,
      field: 'team_id',
    },
  },
  {
    tableName: 'dashboards',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = Dashboard;
