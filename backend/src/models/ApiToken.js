const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ApiToken extends Model {}

ApiToken.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    teamId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'team_id',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    tokenHash: {
      type: DataTypes.STRING(255),
      allowNull: false,
      field: 'token_hash',
    },
    tokenPrefix: {
      type: DataTypes.STRING(10),
      field: 'token_prefix',
    },
    permissions: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    expiresAt: {
      type: DataTypes.DATE,
      field: 'expires_at',
    },
    lastUsedAt: {
      type: DataTypes.DATE,
      field: 'last_used_at',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
      field: 'is_active',
    },
  },
  {
    sequelize,
    modelName: 'ApiToken',
    tableName: 'api_tokens',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

module.exports = ApiToken;
