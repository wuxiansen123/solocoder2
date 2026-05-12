const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MembershipTierBenefit = sequelize.define('MembershipTierBenefit', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  tier_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  benefit_type: {
    type: DataTypes.STRING(50),
    allowNull: false
  },
  benefit_key: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  benefit_value: {
    type: DataTypes.TEXT,
    allowNull: true
  },
  benefit_metadata: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true
  }
}, {
  tableName: 'membership_tier_benefits',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['tier_id'] },
    { fields: ['benefit_type'] },
    { fields: ['tier_id', 'benefit_key'], unique: true }
  ]
});

module.exports = MembershipTierBenefit;
