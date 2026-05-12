const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SubscriptionPlan = sequelize.define('SubscriptionPlan', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  tier_id: {
    type: DataTypes.UUID,
    allowNull: false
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
  billing_cycle: {
    type: DataTypes.ENUM('monthly', 'quarterly', 'yearly', 'custom'),
    allowNull: false
  },
  billing_interval: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  base_price: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'CNY'
  },
  pricing_strategy: {
    type: DataTypes.ENUM('standard', 'tiered', 'volume', 'package'),
    allowNull: false,
    defaultValue: 'standard'
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  has_trial: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  trial_days: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 0
  },
  is_visible: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  sort_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  stripe_product_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  stripe_price_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  deleted_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'subscription_plans',
  paranoid: false,
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['tier_id'] },
    { fields: ['code'], unique: true },
    { fields: ['is_active'] },
    { fields: ['billing_cycle'] },
    { fields: ['sort_order'] }
  ]
});

module.exports = SubscriptionPlan;
