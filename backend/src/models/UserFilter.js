const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Board = require('./Board');

class UserFilter extends Model {}

UserFilter.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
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
    criteria: {
      type: DataTypes.JSONB,
      defaultValue: {},
      allowNull: false,
    },
    isDefault: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_default',
    },
  },
  {
    sequelize,
    modelName: 'UserFilter',
    tableName: 'user_filters',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'board_id', 'name'],
      },
    ],
  }
);

UserFilter.belongsTo(User, {
  as: 'user',
  foreignKey: 'userId',
});

UserFilter.belongsTo(Board, {
  as: 'board',
  foreignKey: 'boardId',
});

User.hasMany(UserFilter, {
  as: 'filters',
  foreignKey: 'userId',
});

Board.hasMany(UserFilter, {
  as: 'userFilters',
  foreignKey: 'boardId',
});

module.exports = UserFilter;
