const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PromotionParticipation = sequelize.define('PromotionParticipation', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  promotion_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  subscription_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  order_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  discount_applied: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  original_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  final_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  participation_metadata: {
    type: DataTypes.JSONB,
    allowNull: true
  }
}, {
  tableName: 'promotion_participations',
  paranoid: false,
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [
    { fields: ['promotion_id'] },
    { fields: ['user_id'] },
    { fields: ['created_at'] }
  ]
});

module.exports = PromotionParticipation;
