const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CouponTemplate = sequelize.define('CouponTemplate', {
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
  coupon_type: {
    type: DataTypes.ENUM('fixed', 'percentage', 'free_trial'),
    allowNull: false
  },
  discount_value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  discount_percentage: {
    type: DataTypes.DECIMAL(5, 2),
    allowNull: true
  },
  minimum_order_value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  maximum_discount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  total_quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  used_quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  per_user_limit: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 1
  },
  per_device_limit: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 1
  },
  valid_from: {
    type: DataTypes.DATE,
    allowNull: true
  },
  valid_until: {
    type: DataTypes.DATE,
    allowNull: true
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  is_public: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  applies_to_plans: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  applies_to_tiers: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  eligibility_rules: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  redemption_rules: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'coupon_templates',
  paranoid: false,
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['code'], unique: true },
    { fields: ['coupon_type'] },
    { fields: ['is_active'] },
    { fields: ['valid_from', 'valid_until'] }
  ]
});

module.exports = CouponTemplate;
