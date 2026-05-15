import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';

interface AutomationRuleAttributes {
    id: string;
    name: string;
    description?: string;
    triggerPoint: string;
    conditionGroups: Array<{ logic: string; conditions: Array<{ field: string; operator: string; value: any }> }>;
    actions: Array<{ action: string; params: Record<string, any> }>;
    priority: number;
    isEnabled: boolean;
    createdBy?: string;
    createdAt: Date;
    updatedAt: Date;
}

interface AutomationRuleCreationAttributes extends Optional<AutomationRuleAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isEnabled' | 'priority'> {}

class AutomationRule extends Model<AutomationRuleAttributes, AutomationRuleCreationAttributes> implements AutomationRuleAttributes {
    public id!: string;
    public name!: string;
    public description?: string;
    public triggerPoint!: string;
    public conditionGroups!: Array<{ logic: string; conditions: Array<{ field: string; operator: string; value: any }> }>;
    public actions!: Array<{ action: string; params: Record<string, any> }>;
    public priority!: number;
    public isEnabled!: boolean;
    public createdBy?: string;
    public readonly createdAt!: Date;
    public readonly updatedAt!: Date;
}

AutomationRule.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        name: {
            type: DataTypes.STRING(100),
            allowNull: false,
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        triggerPoint: {
            type: DataTypes.STRING(50),
            allowNull: false,
            field: 'trigger_point',
            validate: {
                isIn: [['on_ticket_created', 'on_status_changed', 'on_priority_changed', 'on_customer_reply', 'on_sla_breach', 'on_assigned']],
            },
        },
        conditionGroups: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
            field: 'condition_groups',
        },
        actions: {
            type: DataTypes.JSONB,
            allowNull: false,
            defaultValue: [],
        },
        priority: {
            type: DataTypes.INTEGER,
            defaultValue: 0,
        },
        isEnabled: {
            type: DataTypes.BOOLEAN,
            defaultValue: true,
            field: 'is_enabled',
        },
        createdBy: {
            type: DataTypes.UUID,
            allowNull: true,
            field: 'created_by',
            references: {
                model: 'users',
                key: 'id',
            },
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
    },
    {
        sequelize,
        tableName: 'automation_rules',
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ['trigger_point'] },
            { fields: ['is_enabled'] },
        ],
    }
);

AutomationRule.belongsTo(User, { as: 'creator', foreignKey: 'createdBy' });

export default AutomationRule;
