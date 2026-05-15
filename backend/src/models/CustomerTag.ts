import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import CustomerTagRule from './CustomerTagRule';

interface CustomerTagAttributes {
    id: string;
    customerEmail: string;
    tagName: string;
    assignedAt: Date;
    expiresAt?: Date;
}

interface CustomerTagCreationAttributes extends Optional<CustomerTagAttributes, 'id' | 'assignedAt'> {}

class CustomerTag extends Model<CustomerTagAttributes, CustomerTagCreationAttributes> implements CustomerTagAttributes {
    public id!: string;
    public customerEmail!: string;
    public tagName!: string;
    public readonly assignedAt!: Date;
    public expiresAt?: Date;
}

CustomerTag.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        customerEmail: {
            type: DataTypes.STRING(100),
            allowNull: false,
            field: 'customer_email',
        },
        tagName: {
            type: DataTypes.STRING(50),
            allowNull: false,
            field: 'tag_name',
            references: {
                model: 'customer_tag_rules',
                key: 'tag_name',
            },
        },
        assignedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
            field: 'assigned_at',
        },
        expiresAt: {
            type: DataTypes.DATE,
            allowNull: true,
            field: 'expires_at',
        },
    },
    {
        sequelize,
        tableName: 'customer_tags',
        timestamps: false,
        underscored: true,
        indexes: [
            { fields: ['customer_email'] },
        ],
    }
);

CustomerTag.belongsTo(CustomerTagRule, { as: 'rule', foreignKey: 'tagName', targetKey: 'tagName' });

export default CustomerTag;
