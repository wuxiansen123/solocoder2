const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ScheduledExport extends Model {}

ScheduledExport.init(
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
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    exportType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'csv',
      field: 'export_type',
      validate: {
        isIn: [['csv', 'excel']],
      },
    },
    frequency: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['daily', 'weekly', 'monthly', 'custom']],
      },
    },
    scheduleConfig: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'schedule_config',
    },
    destinationType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'destination_type',
      validate: {
        isIn: [['email', 'ftp', 'sftp', 'api']],
      },
    },
    destinationConfig: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'destination_config',
    },
    filters: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_enabled',
    },
    lastRunAt: {
      type: DataTypes.DATE,
      field: 'last_run_at',
    },
    nextRunAt: {
      type: DataTypes.DATE,
      field: 'next_run_at',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    sequelize,
    modelName: 'ScheduledExport',
    tableName: 'scheduled_exports',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = ScheduledExport;
