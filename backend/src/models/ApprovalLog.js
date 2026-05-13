const { DataTypes, Model } = require('sequelize');
const sequelize = require('../config/database');

class ApprovalLog extends Model {}

ApprovalLog.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    submissionId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'submission_id',
    },
    nodeId: {
      type: DataTypes.UUID,
      field: 'node_id',
    },
    approverId: {
      type: DataTypes.UUID,
      field: 'approver_id',
    },
    action: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['submit', 'approve', 'reject', 'transfer', 'resubmit', 'timeout', 'auto_approve', 'auto_reject']],
      },
    },
    level: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 1,
    },
    comment: {
      type: DataTypes.TEXT,
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
  },
  {
    sequelize,
    modelName: 'ApprovalLog',
    tableName: 'approval_logs',
    timestamps: true,
    createdAt: 'created_at',
    updatedAt: false,
  }
);

module.exports = ApprovalLog;
