const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const Card = require('./Card');
const Tag = require('./Tag');

class CardTag extends Model {}

CardTag.init(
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
    tagId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'tag_id',
    },
  },
  {
    sequelize,
    modelName: 'CardTag',
    tableName: 'card_tags',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['card_id', 'tag_id'],
      },
    ],
  }
);

CardTag.belongsTo(Card, {
  as: 'card',
  foreignKey: 'cardId',
});

CardTag.belongsTo(Tag, {
  as: 'tag',
  foreignKey: 'tagId',
});

Card.belongsToMany(Tag, {
  through: CardTag,
  as: 'tags',
  foreignKey: 'cardId',
  otherKey: 'tagId',
});

Tag.belongsToMany(Card, {
  through: CardTag,
  as: 'cards',
  foreignKey: 'tagId',
  otherKey: 'cardId',
});

module.exports = CardTag;
