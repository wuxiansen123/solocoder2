const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DashboardPermission = sequelize.define(
  'DashboardPermission',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    dashboardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'dashboard_id',
    },
    userId: {
      type: DataTypes.UUID,
      field: 'user_id',
    },
    teamId: {
      type: DataTypes.UUID,
      field: 'team_id',
    },
    permissionLevel: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'permission_level',
      validate: {
        isIn: [['viewer', 'editor', 'admin']],
      },
    },
  },
  {
    tableName: 'dashboard_permissions',
    timestamps: true,
    updatedAt: false,
    underscored: false,
  }
);

module.exports = DashboardPermission;
