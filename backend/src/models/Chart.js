const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Chart = sequelize.define(
  'Chart',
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
    title: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    chartType: {
      type: DataTypes.STRING(30),
      allowNull: false,
      field: 'chart_type',
      validate: {
        isIn: [['line', 'bar', 'pie', 'area', 'table', 'metric', 'trend']],
      },
    },
    dataSourceId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'data_source_id',
    },
    queryTemplateId: {
      type: DataTypes.UUID,
      field: 'query_template_id',
    },
    sqlQuery: {
      type: DataTypes.TEXT,
      field: 'sql_query',
    },
    variableValues: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'variable_values',
    },
    fieldMapping: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'field_mapping',
    },
    chartConfig: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'chart_config',
    },
    fixedFilters: {
      type: DataTypes.JSONB,
      defaultValue: [],
      field: 'fixed_filters',
    },
    linkFilters: {
      type: DataTypes.JSONB,
      defaultValue: [],
      field: 'link_filters',
    },
    gridX: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'grid_x',
    },
    gridY: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'grid_y',
    },
    gridW: {
      type: DataTypes.INTEGER,
      defaultValue: 6,
      field: 'grid_w',
    },
    gridH: {
      type: DataTypes.INTEGER,
      defaultValue: 4,
      field: 'grid_h',
    },
    orderIndex: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'order_index',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'charts',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = Chart;
