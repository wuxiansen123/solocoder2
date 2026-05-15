import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

interface CustomerTagRuleAttributes {
    id: string;
    name: string;
    tagName: string;
    tagColor: string;
    description?: string;
    conditionJson: Record<string, any>;
    isEnabled: boolean;
    priority: number;
    createdAt: Date;
    updatedAt: Date;
}

interface CustomerTagRuleCreationAttributes extends Optional<CustomerTagRuleAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isEnabled' | 'priority' | 'tagColor'> {}

class CustomerTagRule extends Model<CustomerTagRuleAttributes, CustomerTagRuleCreationAttributes> implements CustomerTagRuleAttributes {
    public id!: string;
    public name!: string;
    public tagName!: string;
    public tagColor!: string;
    public description?: string;
    public conditionJson!: Record<string, any>;
    public isEnabled!: boolean;
    public priority!: number;
    public readonly createdAt!: Date;
    public readonly updatedAt!: Date;
}

CustomerTagRule.init(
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
        tagName: {
            type: DataTypes.STRING(50),
            allowNull: false,
            unique: true,
            field: 'tag_name',
        },
        tagColor: {
            type: DataTypes.STRING(20),
            defaultValue: '#1890ff',
            field: 'tag_color',
        },
        description: {
            type: DataTypes.TEXT,
            allowNull: true,
        },
        conditionJson: {
            type: DataTypes.JSONB,
            allowNull: false,
            field: 'condition_json',
        },
        isEnabled: {
            type: DataTypes.BOOLEAN,
            defaultValue: true,
            field: 'is_enabled',
        },
        priority: {
            type: DataTypes.INTEGER,
            defaultValue: 0,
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
        tableName: 'customer_tag_rules',
        timestamps: true,
        underscored: true,
    }
);

export default CustomerTagRule;
