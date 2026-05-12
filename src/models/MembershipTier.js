const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const MembershipTier = sequelize.define('MembershipTier', {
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
  display_order: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 0
  },
  is_active: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: true
  },
  min_subscription_value: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: true,
    defaultValue: 0
  },
  upgrade_criteria: {
    type: DataTypes.JSONB,
    allowNull: true
  },
  downgrade_criteria: {
    type: DataTypes.JSONB,
    allowNull: true
  }
}, {
  tableName: 'membership_tiers',
  timestamps: true,
  underscored: true,
  indexes: [
    { fields: ['code'], unique: true },
    { fields: ['is_active'] },
    { fields: ['display_order'] }
  ]
});

module.exports = MembershipTier;
