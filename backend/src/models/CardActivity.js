const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');
const User = require('./User');
const Card = require('./Card');

class CardActivity extends Model {}

CardActivity.init(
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
      field: 'user_id',
    },
    action: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    oldValues: {
      type: DataTypes.JSONB,
      field: 'old_values',
    },
    newValues: {
      type: DataTypes.JSONB,
      field: 'new_values',
    },
  },
  {
    sequelize,
    modelName: 'CardActivity',
    tableName: 'card_activities',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

CardActivity.belongsTo(User, {
  as: 'user',
  foreignKey: 'userId',
});

CardActivity.belongsTo(Card, {
  as: 'card',
  foreignKey: 'cardId',
});

Card.hasMany(CardActivity, {
  as: 'activities',
  foreignKey: 'cardId',
});

User.hasMany(CardActivity, {
  as: 'cardActivities',
  foreignKey: 'userId',
});

module.exports = CardActivity;
