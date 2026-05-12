const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const FieldPermission = sequelize.define('FieldPermission', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true
  },
  organization_id: {
    type: DataTypes.UUID,
    allowNull: false
  },
  resource_type: {
    type: DataTypes.ENUM('task', 'project', 'milestone'),
    allowNull: false
  },
  field_name: {
    type: DataTypes.STRING(100),
    allowNull: false
  },
  field_label: {
    type: DataTypes.STRING(100),
    allowNull: true
  },
  visible_roles: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: ['admin', 'project_manager', 'member']
  },
  editable_roles: {
    type: DataTypes.JSONB,
    allowNull: false,
    defaultValue: ['admin', 'project_manager']
  },
  is_required: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  },
  is_system: {
    type: DataTypes.BOOLEAN,
    allowNull: false,
    defaultValue: false
  }
}, {
  tableName: 'field_permissions',
  timestamps: true,
  underscored: true,
  updatedAt: false,
  indexes: [
    { fields: ['organization_id'] },
    { fields: ['resource_type'] },
    { fields: ['organization_id', 'resource_type', 'field_name'], unique: true }
  ]
});

module.exports = FieldPermission;
