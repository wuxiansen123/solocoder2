const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const SubscriptionChange = sequelize.define('SubscriptionChange', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  subscription_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  change_type: {
    type: DataTypes.ENUM('new', 'renew', 'upgrade', 'downgrade', 'cancel', 'reactivate', 'pause', 'resume', 'expire'),
    allowNull: false
  },
  old_plan_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  new_plan_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  old_tier_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  new_tier_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  old_status: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  new_status: {
    type: DataTypes.STRING(20),
    allowNull: true
  },
  change_metadata: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  admin_notes: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'subscription_changes',
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [
    { fields: ['subscription_id'] },
    { fields: ['user_id'] },
    { fields: ['change_type'] },
    { fields: ['created_at'] }
  ]
});

module.exports = SubscriptionChange;
