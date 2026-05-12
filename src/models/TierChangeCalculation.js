const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const TierChangeCalculation = sequelize.define('TierChangeCalculation', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  subscription_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  old_plan_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  new_plan_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  change_type: {
    type: DataTypes.ENUM('upgrade', 'downgrade'),
    allowNull: true
  },
  effective_strategy: {
    type: DataTypes.ENUM('immediate', 'next_cycle'),
    allowNull: true
  },
  proration_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  refund_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  additional_charge: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  total_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true
  },
  calculation_details: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  data_retention_strategy: {
    type: DataTypes.ENUM('readonly', 'frozen', 'archived', 'deleted', 'unlimited'),
    allowNull: true
  }
}, {
  tableName: 'tier_change_calculations',
  paranoid: false,
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['subscription_id'] },
    { fields: ['created_at'] }
  ]
});

module.exports = TierChangeCalculation;
