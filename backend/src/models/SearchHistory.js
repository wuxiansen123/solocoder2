const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SearchHistory = sequelize.define('SearchHistory', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  userId: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'user_id',
    references: {
      model: 'users',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  query: {
    type: DataTypes.STRING(500),
    allowNull: false,
  },
  boardId: {
    type: DataTypes.UUID,
    field: 'board_id',
    references: {
      model: 'boards',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  resultCount: {
    type: DataTypes.INTEGER,
    field: 'result_count',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'search_history',
  timestamps: false,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['created_at'] },
  ],
});

module.exports = SearchHistory;
