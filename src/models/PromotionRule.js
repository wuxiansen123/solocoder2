const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const PromotionRule = sequelize.define('PromotionRule', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  promotion_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  rule_type: {
    type: DataTypes.ENUM(
      'new_user_only',
      'tier_restricted',
      'plan_restricted',
      'subscription_count',
      'first_purchase',
      'date_range',
      'custom_condition'
    ),
    allowNull: false
  },
  rule_config: {
    type: DataTypes.JSONB,
    allowNull: false
  },
  rule_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  is_negative: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    defaultValue: false
  }
}, {
  tableName: 'promotion_rules',
  paranoid: false,
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [
    { fields: ['promotion_id'] },
    { fields: ['rule_type'] }
  ]
});

module.exports = PromotionRule;
