const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const InvoiceItem = sequelize.define('InvoiceItem', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  invoice_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  subscription_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  plan_id: {
    type: DataTypes.UUID,
    allowNull: true
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: false
  },
  quantity: {
    type: DataTypes.INTEGER,
    allowNull: false,
    defaultValue: 1
  },
  unit_price: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false
  },
  tax_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  discount_amount: {
    type: DataTypes.DECIMAL(10, 2),
    allowNull: false,
    defaultValue: 0
  },
  period_start: {
    type: DataTypes.DATE,
    allowNull: true
  },
  period_end: {
    type: DataTypes.DATE,
    allowNull: true
  },
  item_type: {
    type: DataTypes.ENUM('subscription', 'addon', 'one_time', 'setup_fee', 'proration'),
    allowNull: true
  }
}, {
  tableName: 'invoice_items',
  timestamps: true,
  updatedAt: false,
  underscored: true,
  indexes: [
    { fields: ['invoice_id'] },
    { fields: ['subscription_id'] }
  ]
});

module.exports = InvoiceItem;
