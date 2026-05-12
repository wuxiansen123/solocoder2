const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const Payment = sequelize.define('Payment', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  invoice_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  payment_method: {
    type: DataTypes.STRING(30),
    allowNull: false
  },
  payment_provider: {
    type: DataTypes.ENUM('stripe', 'alipay', 'wechat', 'manual'),
    allowNull: false
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  currency: {
    type: DataTypes.STRING(3),
    allowNull: false,
    defaultValue: 'CNY'
  },
  status: {
    type: DataTypes.ENUM('pending', 'succeeded', 'failed', 'refunded', 'partially_refunded', 'cancelled'),
    allowNull: false
  },
  stripe_payment_intent_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  stripe_charge_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  external_payment_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  failure_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  refund_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    defaultValue: 0
  },
  refund_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  payment_metadata: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  succeeded_at: {
    type: DataTypes.DATE,
    allowNull: true
  }
}, {
  tableName: 'payments',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['invoice_id'] },
    { fields: ['status'] },
    { fields: ['payment_provider'] },
    { fields: ['created_at'] }
  ]
});

module.exports = Payment;
