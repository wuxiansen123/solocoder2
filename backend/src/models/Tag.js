const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const Board = require('./Board');

class Tag extends Model {}

Tag.init(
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
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    color: {
      type: DataTypes.STRING(20),
      defaultValue: '#3b82f6',
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'Tag',
    tableName: 'tags',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['board_id', 'name'],
      },
    ],
  }
);

Tag.belongsTo(Board, {
  as: 'board',
  foreignKey: 'boardId',
});

Board.hasMany(Tag, {
  as: 'tags',
  foreignKey: 'boardId',
});

module.exports = Tag;
