const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const QueryTemplate = sequelize.define(
  'QueryTemplate',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    dataSourceId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'data_source_id',
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    sqlTemplate: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'sql_template',
    },
    variables: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'query_templates',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = QueryTemplate;
