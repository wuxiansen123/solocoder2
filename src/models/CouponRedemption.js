const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const CouponRedemption = sequelize.define('CouponRedemption', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  coupon_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  template_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  order_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  subscription_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  invoice_id: {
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
  redemption_metadata: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true
  },
  user_agent: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  device_fingerprint: {
    type: DataTypes.STRING(255),
    allowNull: true
  }
}, {
  tableName: 'coupon_redemptions',
  paranoid: false,
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [
    { fields: ['coupon_id'] },
    { fields: ['user_id'] },
    { fields: ['template_id'] },
    { fields: ['created_at'] }
  ]
});

module.exports = CouponRedemption;
