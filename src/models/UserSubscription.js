const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UserSubscription = sequelize.define('UserSubscription', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  plan_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  tier_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  status: {
    type: DataTypes.ENUM('pending', 'active', 'paused', 'cancelled', 'expired', 'past_due', 'trialing'),
    allowNull: false,
    defaultValue: 'pending'
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  current_period_start: {
    type: DataTypes.DATE,
    allowNull: false
  },
  current_period_end: {
    type: DataTypes.DATE,
    allowNull: false
  },
  trial_start: {
    type: DataTypes.DATE,
    allowNull: true
  },
  trial_end: {
    type: DataTypes.DATE,
    allowNull: true
  },
  cancel_at_period_end: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  cancelled_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  cancellation_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  next_billing_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  stripe_subscription_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  stripe_customer_id: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  auto_renew: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  }
}, {
  tableName: 'user_subscriptions',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['plan_id'] },
    { fields: ['tier_id'] },
    { fields: ['status'] },
    { fields: ['current_period_end'] },
    { fields: ['next_billing_at'] }
  ]
});

module.exports = UserSubscription;
