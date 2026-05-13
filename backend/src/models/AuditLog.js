const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AuditLog = sequelize.define('AuditLog', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  actorId: {
    type: DataTypes.UUID,
    field: 'actor_id',
    references: {
      model: 'users',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  actorType: {
    type: DataTypes.STRING(20),
    defaultValue: 'user',
    field: 'actor_type',
    validate: {
      isIn: [['user', 'system', 'automation']],
    },
  },
  action: {
    type: DataTypes.STRING(50),
    allowNull: false,
    validate: {
      isIn: [[
        'card_created',
        'card_updated',
        'card_moved',
        'card_deleted',
        'board_created',
        'board_updated',
        'board_deleted',
        'team_created',
        'team_updated',
        'member_added',
        'member_removed',
        'member_role_updated',
        'rule_created',
        'rule_updated',
        'rule_deleted',
        'file_uploaded',
        'file_deleted',
        'comment_created',
        'comment_updated',
        'comment_deleted',
      ]],
    },
  },
  targetType: {
    type: DataTypes.STRING(50),
    allowNull: false,
    field: 'target_type',
  },
  targetId: {
    type: DataTypes.UUID,
    field: 'target_id',
  },
  boardId: {
    type: DataTypes.UUID,
    field: 'board_id',
    references: {
      model: 'boards',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  teamId: {
    type: DataTypes.UUID,
    field: 'team_id',
    references: {
      model: 'teams',
      key: 'id',
    },
    onDelete: 'SET NULL',
  },
  changes: {
    type: DataTypes.JSONB,
  },
  metadata: {
    type: DataTypes.JSONB,
    defaultValue: {},
  },
  ipAddress: {
    type: DataTypes.STRING(45),
    field: 'ip_address',
  },
  userAgent: {
    type: DataTypes.TEXT,
    field: 'user_agent',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
}, {
  tableName: 'audit_logs',
  timestamps: false,
  indexes: [
    { fields: ['actor_id'] },
    { fields: ['action'] },
    { fields: ['target_type', 'target_id'] },
    { fields: ['board_id'] },
    { fields: ['team_id'] },
    { fields: ['created_at'] },
  ],
});

module.exports = AuditLog;
