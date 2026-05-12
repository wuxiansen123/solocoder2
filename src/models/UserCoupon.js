const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UserCoupon = sequelize.define('UserCoupon', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  template_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  coupon_code: {
    type: DataTypes.STRING(50),
    allowNull: false,
    unique: true
  },
  status: {
    type: DataTypes.ENUM('active', 'used', 'expired', 'revoked'),
    allowNull: false,
    defaultValue: 'active'
  },
  source: {
    type: DataTypes.ENUM('bulk', 'direct', 'promotion', 'referral'),
    allowNull: true
  },
  source_metadata: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  issued_at: {
    type: DataTypes.DATE,
    allowNull: false,
    defaultValue: DataTypes.NOW
  },
  valid_from: {
    type: DataTypes.DATE,
    allowNull: true
  },
  valid_until: {
    type: DataTypes.DATE,
    allowNull: true
  },
  used_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  used_by_order_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  device_fingerprint: {
    type: DataTypes.STRING(255),
    allowNull: true
  },
  ip_address: {
    type: DataTypes.STRING(45),
    allowNull: true
  }
}, {
  tableName: 'user_coupons',
  paranoid: false,
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['template_id'] },
    { fields: ['status'] },
    { fields: ['coupon_code'], unique: true },
    { fields: ['valid_until'] },
    { fields: ['device_fingerprint'] }
  ]
});

module.exports = UserCoupon;
