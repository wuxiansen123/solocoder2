const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DashboardShare = sequelize.define(
  'DashboardShare',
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
    shareToken: {
      type: DataTypes.STRING(100),
      allowNull: false,
      unique: true,
      field: 'share_token',
    },
    passwordHash: {
      type: DataTypes.STRING(255),
      field: 'password_hash',
    },
    expiresAt: {
      type: DataTypes.DATE,
      field: 'expires_at',
    },
    allowedDomains: {
      type: DataTypes.ARRAY(DataTypes.STRING),
      defaultValue: [],
      field: 'allowed_domains',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_active',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
    viewsCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'views_count',
    },
    lastViewedAt: {
      type: DataTypes.DATE,
      field: 'last_viewed_at',
    },
  },
  {
    tableName: 'dashboard_shares',
    timestamps: true,
    updatedAt: false,
    underscored: false,
  }
);

module.exports = DashboardShare;
