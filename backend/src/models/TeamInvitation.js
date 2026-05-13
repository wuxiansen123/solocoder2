const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Team = require('./Team');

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
    },
    invitedBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'invited_by',
    },
    token: {
      type: DataTypes.STRING(255),
      allowNull: false,
      unique: true,
    },
    expiresAt: {
      type: DataTypes.DATE,
      allowNull: false,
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
    updatedAt: false,
  }
);

TeamInvitation.belongsTo(User, {
  as: 'inviter',
  foreignKey: 'invitedBy',
});

TeamInvitation.belongsTo(User, {
  as: 'user',
  foreignKey: 'usedBy',
});

TeamInvitation.belongsTo(Team, {
  as: 'team',
  foreignKey: 'teamId',
});

Team.hasMany(TeamInvitation, {
  as: 'invitations',
  foreignKey: 'teamId',
});

module.exports = TeamInvitation;
