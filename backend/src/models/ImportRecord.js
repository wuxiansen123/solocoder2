const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ImportRecord extends Model {}

ImportRecord.init(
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
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    fileName: {
      type: DataTypes.STRING(500),
      field: 'file_name',
    },
    fileUrl: {
      type: DataTypes.STRING(500),
      field: 'file_url',
    },
    totalCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'total_count',
    },
    successCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'success_count',
    },
    failedCount: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
      field: 'failed_count',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['pending', 'processing', 'completed', 'failed']],
      },
    },
    fieldMapping: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'field_mapping',
    },
    errorDetails: {
      type: DataTypes.JSONB,
      defaultValue: [],
      field: 'error_details',
    },
    startedAt: {
      type: DataTypes.DATE,
      field: 'started_at',
    },
    finishedAt: {
      type: DataTypes.DATE,
      field: 'finished_at',
    },
  },
  {
    sequelize,
    modelName: 'ImportRecord',
    tableName: 'import_records',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

module.exports = ImportRecord;
