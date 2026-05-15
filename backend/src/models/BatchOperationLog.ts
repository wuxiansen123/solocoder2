import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';

interface BatchOperationLogAttributes {
    id: string;
    operationType: string;
    ticketIds: string[];
    params: Record<string, any>;
    totalCount: number;
    successCount: number;
    failedCount: number;
    errorDetails?: Record<string, any>;
    executedBy?: string;
    executedAt: Date;
}

interface BatchOperationLogCreationAttributes extends Optional<BatchOperationLogAttributes, 'id' | 'executedAt' | 'successCount' | 'failedCount' | 'totalCount'> {}

class BatchOperationLog extends Model<BatchOperationLogAttributes, BatchOperationLogCreationAttributes> implements BatchOperationLogAttributes {
    public id!: string;
    public operationType!: string;
    public ticketIds!: string[];
    public params!: Record<string, any>;
    public totalCount!: number;
    public successCount!: number;
    public failedCount!: number;
    public errorDetails?: Record<string, any>;
    public executedBy?: string;
    public readonly executedAt!: Date;
}

BatchOperationLog.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        operationType: {
            type: DataTypes.STRING(50),
            allowNull: false,
            field: 'operation_type',
            validate: {
                isIn: [['update_status', 'assign', 'update_priority', 'add_tags', 'add_note', 'export']],
            },
        },
        ticketIds: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
            field: 'ticket_ids',
        },
        params: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: {},
        },
        totalCount: {
            type: DataTypes.INTEGER,
            defaultValue: 0,
            field: 'total_count',
        },
        successCount: {
            type: DataTypes.INTEGER,
            defaultValue: 0,
            field: 'success_count',
        },
        failedCount: {
            type: DataTypes.INTEGER,
            defaultValue: 0,
            field: 'failed_count',
        },
        errorDetails: {
            type: DataTypes.JSONB,
            allowNull: true,
            field: 'error_details',
        },
        executedBy: {
            type: DataTypes.UUID,
            allowNull: true,
            field: 'executed_by',
            references: {
                model: 'users',
                key: 'id',
            },
        },
        executedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
            field: 'executed_at',
        },
    },
    {
        sequelize,
        tableName: 'batch_operation_logs',
        timestamps: false,
        underscored: true,
        indexes: [
            { fields: ['operation_type'] },
            { fields: ['executed_at'] },
        ],
    }
);

BatchOperationLog.belongsTo(User, { as: 'executor', foreignKey: 'executedBy' });

export default BatchOperationLog;
