const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Promotion = sequelize.define('Promotion', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  code: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  promotion_type: {
    type: DataTypes.ENUM(
      'time_limited_discount',
      'buy_one_get_one',
      'first_month_special',
      'bundle_deal',
      'flash_sale',
      'loyalty_reward',
      'referral_bonus'
    ),
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('draft', 'scheduled', 'active', 'paused', 'ended', 'cancelled'),
    allowNull: false,
    defaultValue: 'draft'
  },
  start_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  end_time: {
    type: DataTypes.DATE,
    allowNull: false
  },
  timezone: {
    type: DataTypes.STRING(50),
    allowNull: true,
    defaultValue: 'Asia/Shanghai'
  },
  discount_type: {
    type: DataTypes.ENUM('percentage', 'fixed', 'free'),
    allowNull: true
  },
  discount_value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  discount_percentage: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true
  },
  maximum_discount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  minimum_order_value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  usage_limit: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 0
  },
  usage_count: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  per_user_limit: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 1
  },
  target_audience: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  eligibility_rules: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  applicable_plans: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  applicable_tiers: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  auto_apply: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    defaultValue: false
  },
  stackable: {
    type: DataTypes.BOOLEAN,
    allowNull: true,
    defaultValue: false
  },
  display_settings: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  tracking_pixels: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'promotions',
  paranoid: false,
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['code'], unique: true },
    { fields: ['promotion_type'] },
    { fields: ['status'] },
    { fields: ['start_time', 'end_time'] }
  ]
});

module.exports = Promotion;
