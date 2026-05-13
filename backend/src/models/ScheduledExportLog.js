const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ScheduledExportLog extends Model {}

ScheduledExportLog.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    exportId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'export_id',
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['success', 'failed', 'running']],
      },
    },
    recordCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'record_count',
    },
    fileUrl: {
      type: DataTypes.STRING(500),
      field: 'file_url',
    },
    errorMessage: {
      type: DataTypes.TEXT,
      field: 'error_message',
    },
    startedAt: {
      type: DataTypes.DATE,
      allowNull: false,
      field: 'started_at',
    },
    finishedAt: {
      type: DataTypes.DATE,
      field: 'finished_at',
    },
  },
  {
    sequelize,
    modelName: 'ScheduledExportLog',
    tableName: 'scheduled_export_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

module.exports = ScheduledExportLog;
