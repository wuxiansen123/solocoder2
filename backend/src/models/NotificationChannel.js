const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NotificationChannel = sequelize.define(
  'NotificationChannel',
  {
    id: {
      type: DataTypes.UUID,
      primaryKey: true,
      defaultValue: DataTypes.UUIDV4,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    type: {
      type: DataTypes.STRING(30),
      allowNull: false,
      validate: {
        isIn: [['email', 'webhook', 'dingtalk', 'wechat_robot', 'slack', 'feishu']],
      },
    },
    config: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    isDefault: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_default',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_active',
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'created_by',
    },
  },
  {
    tableName: 'notification_channels',
    paranoid: true,
    timestamps: true,
    underscored: false,
  }
);

module.exports = NotificationChannel;
