const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Board = require('./Board');
const BoardColumn = require('./BoardColumn');

class Card extends Model {}

Card.init(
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
    columnId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'column_id',
    },
    creatorId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'creator_id',
    },
    assigneeId: {
      type: DataTypes.UUID,
      field: 'assignee_id',
    },
    title: {
      type: DataTypes.STRING(300),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
    },
    priority: {
      type: DataTypes.ENUM('urgent', 'high', 'medium', 'low'),
      defaultValue: 'medium',
      allowNull: false,
    },
    dueDate: {
      type: DataTypes.DATE,
      field: 'due_date',
    },
    position: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      allowNull: false,
    },
    version: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
      allowNull: false,
    },
    deletedAt: {
      type: DataTypes.DATE,
      field: 'deleted_at',
    },
  },
  {
    sequelize,
    modelName: 'Card',
    tableName: 'cards',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

Card.belongsTo(User, {
  as: 'creator',
  foreignKey: 'creatorId',
});

Card.belongsTo(User, {
  as: 'assignee',
  foreignKey: 'assigneeId',
});

Card.belongsTo(Board, {
  as: 'board',
  foreignKey: 'boardId',
});

Card.belongsTo(BoardColumn, {
  as: 'column',
  foreignKey: 'columnId',
});

Board.hasMany(Card, {
  as: 'cards',
  foreignKey: 'boardId',
});

BoardColumn.hasMany(Card, {
  as: 'cards',
  foreignKey: 'columnId',
});

module.exports = Card;
