const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DashboardTemplateLink = sequelize.define(
  'DashboardTemplateLink',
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
    templateId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'template_id',
    },
    templateVersion: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'template_version',
    },
    syncEnabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'sync_enabled',
    },
    lastSyncedAt: {
      type: DataTypes.DATE,
      field: 'last_synced_at',
    },
  },
  {
    tableName: 'dashboard_template_links',
    timestamps: true,
    updatedAt: false,
    underscored: false,
    indexes: [
      {
        unique: true,
        fields: ['dashboard_id', 'template_id'],
      },
    ],
  }
);

module.exports = DashboardTemplateLink;
