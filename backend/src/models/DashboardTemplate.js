const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DashboardTemplate = sequelize.define(
  'DashboardTemplate',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    category: {
      type: DataTypes.STRING(50),
      defaultValue: 'general',
      validate: {
        isIn: [['business', 'operations', 'system', 'user_behavior', 'finance', 'marketing', 'sales', 'general']],
      },
    },
    icon: {
      type: DataTypes.STRING(100),
    },
    previewImageUrl: {
      type: DataTypes.STRING(500),
      field: 'preview_image_url',
    },
    templateData: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'template_data',
    },
    version: {
      type: DataTypes.STRING(20),
      defaultValue: '1.0.0',
    },
    isPreset: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_preset',
    },
    isPublic: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_public',
    },
    usageCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'usage_count',
    },
    rating: {
      type: DataTypes.DECIMAL(3, 2),
      defaultValue: 0.0,
    },
    createdBy: {
      type: DataTypes.UUID,
      field: 'created_by',
    },
  },
  {
    tableName: 'dashboard_templates',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = DashboardTemplate;
