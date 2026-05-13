const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const Board = require('./Board');

class BoardColumn extends Model {}

BoardColumn.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    boardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'board_id',
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    position: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    wipLimit: {
      type: DataTypes.INTEGER,
      field: 'wip_limit',
    },
    color: {
      type: DataTypes.STRING(20),
    },
    settings: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
  },
  {
    sequelize,
    modelName: 'BoardColumn',
    tableName: 'board_columns',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

BoardColumn.belongsTo(Board, {
  as: 'board',
  foreignKey: 'boardId',
});

Board.hasMany(BoardColumn, {
  as: 'boardColumns',
  foreignKey: 'boardId',
});

module.exports = BoardColumn;
