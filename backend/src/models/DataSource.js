const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DataSource = sequelize.define(
  'DataSource',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['postgresql', 'mysql', 'clickhouse']],
      },
    },
    host: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    port: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    database: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    username: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    passwordEncrypted: {
      type: DataTypes.TEXT,
      allowNull: false,
      field: 'password_encrypted',
    },
    connectionParams: {
      type: DataTypes.JSONB,
      defaultValue: {},
      field: 'connection_params',
    },
    poolMax: {
      type: DataTypes.INTEGER,
      defaultValue: 5,
      field: 'pool_max',
    },
    poolIdleTimeout: {
      type: DataTypes.INTEGER,
      defaultValue: 30000,
      field: 'pool_idle_timeout',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_active',
    },
    lastTestAt: {
      type: DataTypes.DATE,
      field: 'last_test_at',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'data_sources',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = DataSource;
