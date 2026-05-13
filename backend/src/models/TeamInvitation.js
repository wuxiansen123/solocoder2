const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class TeamInvitation extends Model {}

TeamInvitation.init(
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
      references: {
        model: 'teams',
        key: 'id',
      },
    },
    invitedBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'invited_by',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    token: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    expiresAt: {
      type: DataTypes.DATE,
      field: 'expires_at',
    },
    isUsed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_used',
    },
    usedBy: {
      type: DataTypes.UUID,
      field: 'used_by',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    usedAt: {
      type: DataTypes.DATE,
      field: 'used_at',
    },
  },
  {
    sequelize,
    modelName: 'TeamInvitation',
    tableName: 'team_invitations',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = TeamInvitation;
