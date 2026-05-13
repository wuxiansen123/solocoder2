const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Team = require('./Team');

class TeamMember extends Model {}

TeamMember.init(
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
    role: {
      type: DataTypes.ENUM('admin', 'editor', 'viewer'),
      defaultValue: 'viewer',
      allowNull: false,
    },
    joinedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'joined_at',
    },
  },
  {
    sequelize,
    modelName: 'TeamMember',
    tableName: 'team_members',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        unique: true,
        fields: ['team_id', 'user_id'],
      },
    ],
  }
);

TeamMember.belongsTo(User, {
  as: 'user',
  foreignKey: 'userId',
});

TeamMember.belongsTo(Team, {
  as: 'team',
  foreignKey: 'teamId',
});

Team.belongsToMany(User, {
  through: TeamMember,
  as: 'members',
  foreignKey: 'teamId',
  otherKey: 'userId',
});

User.belongsToMany(Team, {
  through: TeamMember,
  as: 'teams',
  foreignKey: 'userId',
  otherKey: 'teamId',
});

module.exports = TeamMember;
