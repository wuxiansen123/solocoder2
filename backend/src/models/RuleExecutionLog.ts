import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import Ticket from './Ticket';
import AutomationRule from './AutomationRule';

interface RuleExecutionLogAttributes {
    id: string;
    ruleId?: string;
    ticketId: string;
    triggerPoint: string;
    conditionMatchResult: boolean;
    actionResults: Array<{ action: string; success: boolean; message?: string }>;
    errorMessage?: string;
    executedAt: Date;
}

interface RuleExecutionLogCreationAttributes extends Optional<RuleExecutionLogAttributes, 'id' | 'executedAt'> {}

class RuleExecutionLog extends Model<RuleExecutionLogAttributes, RuleExecutionLogCreationAttributes> implements RuleExecutionLogAttributes {
    public id!: string;
    public ruleId?: string;
    public ticketId!: string;
    public triggerPoint!: string;
    public conditionMatchResult!: boolean;
    public actionResults!: Array<{ action: string; success: boolean; message?: string }>;
    public errorMessage?: string;
    public readonly executedAt!: Date;
}

RuleExecutionLog.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        ruleId: {
            type: DataTypes.UUID,
            allowNull: true,
            field: 'rule_id',
            references: {
                model: 'automation_rules',
                key: 'id',
            },
        },
        ticketId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: 'ticket_id',
            references: {
                model: 'tickets',
                key: 'id',
            },
        },
        triggerPoint: {
            type: DataTypes.STRING(50),
            allowNull: false,
            field: 'trigger_point',
        },
        conditionMatchResult: {
            type: DataTypes.BOOLEAN,
            allowNull: false,
            field: 'condition_match_result',
        },
        actionResults: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
            field: 'action_results',
        },
        errorMessage: {
            type: DataTypes.TEXT,
            allowNull: true,
            field: 'error_message',
        },
        executedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
            field: 'executed_at',
        },
    },
    {
        sequelize,
        tableName: 'rule_execution_logs',
        timestamps: false,
        underscored: true,
        indexes: [
            { fields: ['rule_id'] },
            { fields: ['ticket_id', 'executed_at'] },
            { fields: ['trigger_point'] },
        ],
    }
);

RuleExecutionLog.belongsTo(AutomationRule, { as: 'rule', foreignKey: 'ruleId' });
RuleExecutionLog.belongsTo(Ticket, { as: 'ticket', foreignKey: 'ticketId' });

export default RuleExecutionLog;
