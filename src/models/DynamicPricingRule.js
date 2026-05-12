const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const DynamicPricingRule = sequelize.define('DynamicPricingRule', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  rule_type: {
    type: DataTypes.ENUM(
      'usage_based',
      'long_term_discount',
      'loyalty_discount',
      'ab_test_variant',
      'time_based',
      'segment_based'
    ),
    allowNull: false
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  priority: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  conditions: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  adjustments: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  target_plans: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  target_tiers: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  effective_from: {
    type: DataTypes.DATE,
    allowNull: true
  },
  effective_until: {
    type: DataTypes.DATE,
    allowNull: true
  },
  created_by: {
    type: DataTypes.UUID,
    allowNull: true
  }
}, {
  tableName: 'dynamic_pricing_rules',
  paranoid: false,
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['rule_type'] },
    { fields: ['is_active'] },
    { fields: ['priority'] }
  ]
});

module.exports = DynamicPricingRule;
