const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Team = require('./Team');

class Board extends Model {}

Board.init(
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
    creatorId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'creator_id',
    },
    name: {
      type: DataTypes.STRING(200),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    columns: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    settings: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    deletedAt: {
      type: DataTypes.DATE,
      field: 'deleted_at',
    },
  },
  {
    sequelize,
    modelName: 'Board',
    tableName: 'boards',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

Board.belongsTo(User, {
  as: 'creator',
  foreignKey: 'creatorId',
});

Board.belongsTo(Team, {
  as: 'team',
  foreignKey: 'teamId',
});

Team.hasMany(Board, {
  as: 'boards',
  foreignKey: 'teamId',
});

User.hasMany(Board, {
  as: 'createdBoards',
  foreignKey: 'creatorId',
});

module.exports = Board;
