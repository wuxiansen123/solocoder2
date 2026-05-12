const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const UpgradeRecommendation = sequelize.define('UpgradeRecommendation', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  user_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  current_subscription_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  recommended_plan_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  recommended_tier_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  recommendation_type: {
    type: DataTypes.ENUM('upgrade', 'downgrade', 'sidegrade'),
    allowNull: true
  },
  recommendation_reason: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  expected_benefits: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  price_impact: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  is_accepted: {
    type: DataTypes.BOOLEAN,
    allowNull: true
  },
  accepted_at: {
    type: DataTypes.DATE,
    allowNull: true
  },
  display_count: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 0
  },
  click_count: {
    type: DataTypes.INTEGER,
    allowNull: true,
    defaultValue: 0
  }
}, {
  tableName: 'upgrade_recommendations',
  paranoid: false,
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['user_id'] },
    { fields: ['current_subscription_id'] },
    { fields: ['recommendation_type'] },
    { fields: ['created_at'] }
  ]
});

module.exports = UpgradeRecommendation;
