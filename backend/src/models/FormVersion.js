const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class FormVersion extends Model {}

FormVersion.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    formId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'form_id',
      references: {
        model: 'forms',
        key: 'id',
      },
    },
    versionNumber: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'version_number',
    },
    title: {
      type: DataTypes.STRING(300),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    themeConfig: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'theme_config',
    },
    thankYouMessage: {
      type: DataTypes.TEXT,
      field: 'thank_you_message',
    },
    redirectUrl: {
      type: DataTypes.STRING(500),
      field: 'redirect_url',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
      references: {
        model: 'users',
        key: 'id',
      },
    },
  },
  {
    sequelize,
    modelName: 'FormVersion',
    tableName: 'form_versions',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = FormVersion;
