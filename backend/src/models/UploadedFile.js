const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class UploadedFile extends Model {}

UploadedFile.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    submissionId: {
      type: DataTypes.UUID,
      field: 'submission_id',
      references: {
        model: 'submissions',
        key: 'id',
      },
    },
    fieldId: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'field_id',
    },
    originalName: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'original_name',
    },
    storedName: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'stored_name',
    },
    filePath: {
      type: DataTypes.STRING(500),
      allowNull: false,
      field: 'file_path',
    },
    fileSize: {
      type: DataTypes.BIGINT,
      allowNull: false,
      field: 'file_size',
    },
    mimeType: {
      type: DataTypes.STRING(100),
      field: 'mime_type',
    },
    fileUrl: {
      type: DataTypes.STRING(500),
      field: 'file_url',
    },
  },
  {
    sequelize,
    modelName: 'UploadedFile',
    tableName: 'uploaded_files',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = UploadedFile;
