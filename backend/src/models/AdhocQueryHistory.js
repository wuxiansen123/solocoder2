const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AdhocQueryHistory = sequelize.define(
  'AdhocQueryHistory',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    dataSourceId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'data_source_id',
    },
    dashboardId: {
      type: DataTypes.UUID,
      field: 'dashboard_id',
    },
    sqlQuery: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'sql_query',
    },
    resultPreview: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'result_preview',
    },
    executionTimeMs: {
      type: DataTypes.INTEGER,
      field: 'execution_time_ms',
    },
    rowCount: {
      type: DataTypes.INTEGER,
      field: 'row_count',
    },
    isSaved: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_saved',
    },
    savedName: {
      type: DataTypes.STRING(200),
      field: 'saved_name',
    },
  },
  {
    tableName: 'adhoc_query_history',
    timestamps: true,
    updatedAt: false,
    underscored: false,
  }
);

module.exports = AdhocQueryHistory;
