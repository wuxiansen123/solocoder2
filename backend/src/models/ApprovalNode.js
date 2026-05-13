const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ApprovalNode extends Model {}

ApprovalNode.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    flowId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'flow_id',
    },
    level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    nodeType: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'approver',
      field: 'node_type',
      validate: {
        isIn: [['approver', 'cc', 'condition']],
      },
    },
    approverType: {
      type: DataTypes.STRING(20),
      field: 'approver_type',
      validate: {
        isIn: [['user', 'role', 'creator']],
      },
    },
    approverId: {
      type: DataTypes.UUID,
      field: 'approver_id',
    },
    approverRole: {
      type: DataTypes.STRING(20),
      field: 'approver_role',
    },
    timeoutHours: {
      type: DataTypes.INTEGER,
      defaultValue: 72,
      field: 'timeout_hours',
    },
    timeoutAction: {
      type: DataTypes.STRING(20),
      defaultValue: 'auto_pass',
      field: 'timeout_action',
      validate: {
        isIn: [['auto_pass', 'auto_reject', 'notify']],
      },
    },
    conditions: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    config: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    position: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
  },
  {
    sequelize,
    modelName: 'ApprovalNode',
    tableName: 'approval_nodes',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: 'updated_at',
  }
);

module.exports = ApprovalNode;
