const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Card = require('./Card');

class Comment extends Model {}

Comment.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    cardId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'card_id',
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
    },
    parentId: {
      type: DataTypes.UUID,
      field: 'parent_id',
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    mentions: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    deletedAt: {
      type: DataTypes.DATE,
      field: 'deleted_at',
    },
  },
  {
    sequelize,
    modelName: 'Comment',
    tableName: 'comments',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
    paranoid: true,
    deletedAt: 'deleted_at',
  }
);

Comment.belongsTo(User, {
  as: 'user',
  foreignKey: 'userId',
});

Comment.belongsTo(Card, {
  as: 'card',
  foreignKey: 'cardId',
});

Comment.belongsTo(Comment, {
  as: 'parent',
  foreignKey: 'parentId',
});

Comment.hasMany(Comment, {
  as: 'replies',
  foreignKey: 'parentId',
});

Card.hasMany(Comment, {
  as: 'comments',
  foreignKey: 'cardId',
});

User.hasMany(Comment, {
  as: 'comments',
  foreignKey: 'userId',
});

module.exports = Comment;
