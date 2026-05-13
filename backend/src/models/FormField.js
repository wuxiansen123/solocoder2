const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class FormField extends Model {}

FormField.init(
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
      defaultValue: 1,
      field: 'version_number',
    },
    fieldId: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'field_id',
    },
    fieldType: {
      type: DataTypes.STRING(30),
      allowNull: false,
      field: 'field_type',
    },
    position: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    config: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
  },
  {
    sequelize,
    modelName: 'FormField',
    tableName: 'form_fields',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = FormField;
