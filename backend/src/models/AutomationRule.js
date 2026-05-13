const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const AutomationRule = sequelize.define('AutomationRule', {
  id: {
    type: DataTypes.UUID,
    defaultValue: DataTypes.UUIDV4,
    primaryKey: true,
  },
  teamId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'team_id',
    references: {
      model: 'teams',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  boardId: {
    type: DataTypes.UUID,
    allowNull: true,
    field: 'board_id',
    references: {
      model: 'boards',
      key: 'id',
    },
    onDelete: 'CASCADE',
  },
  name: {
    type: DataTypes.STRING(200),
    allowNull: false,
  },
  description: {
    type: DataTypes.TEXT,
    allowNull: true,
  },
  isEnabled: {
    type: DataTypes.BOOLEAN,
    defaultValue: true,
    field: 'is_enabled',
  },
  priority: {
    type: DataTypes.INTEGER,
    defaultValue: 50,
    validate: {
      min: 1,
      max: 100,
    },
  },
  triggerType: {
    type: DataTypes.STRING(50),
    allowNull: false,
    field: 'trigger_type',
    validate: {
      isIn: [['card_created', 'card_moved', 'card_due', 'card_updated', 'member_added']],
    },
  },
  triggerConfig: {
    type: DataTypes.JSONB,
    defaultValue: {},
    field: 'trigger_config',
  },
  conditions: {
    type: DataTypes.JSONB,
    defaultValue: [],
  },
  actions: {
    type: DataTypes.JSONB,
    defaultValue: [],
  },
  createdBy: {
    type: DataTypes.UUID,
    allowNull: false,
    field: 'created_by',
    references: {
      model: 'users',
      key: 'id',
    },
    onDelete: 'RESTRICT',
  },
  createdAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'created_at',
  },
  updatedAt: {
    type: DataTypes.DATE,
    defaultValue: DataTypes.NOW,
    field: 'updated_at',
  },
  deletedAt: {
    type: DataTypes.DATE,
    field: 'deleted_at',
  },
}, {
  tableName: 'automation_rules',
  paranoid: true,
  timestamps: true,
});

module.exports = AutomationRule;
