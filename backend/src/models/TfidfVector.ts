import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import Ticket from './Ticket';

interface TfidfVectorAttributes {
    id: string;
    ticketId: string;
    vector: Record<string, number>;
    vectorVersion: number;
    calculatedAt: Date;
}

interface TfidfVectorCreationAttributes extends Optional<TfidfVectorAttributes, 'id' | 'calculatedAt' | 'vectorVersion'> {}

class TfidfVector extends Model<TfidfVectorAttributes, TfidfVectorCreationAttributes> implements TfidfVectorAttributes {
    public id!: string;
    public ticketId!: string;
    public vector!: Record<string, number>;
    public vectorVersion!: number;
    public readonly calculatedAt!: Date;
}

TfidfVector.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        ticketId: {
            type: DataTypes.UUID,
            allowNull: false,
            unique: true,
            field: 'ticket_id',
            references: {
                model: 'tickets',
                key: 'id',
            },
        },
        vector: {
            type: DataTypes.JSONB,
            allowNull: false,
        },
        vectorVersion: {
            type: DataTypes.INTEGER,
            defaultValue: 1,
            field: 'vector_version',
        },
        calculatedAt: {
            type: DataTypes.DATE,
            defaultValue: DataTypes.NOW,
            field: 'calculated_at',
        },
    },
    {
        sequelize,
        tableName: 'tfidf_vectors',
        timestamps: false,
        underscored: true,
        indexes: [
            { fields: ['ticket_id'] },
        ],
    }
);

TfidfVector.belongsTo(Ticket, { as: 'ticket', foreignKey: 'ticketId' });
Ticket.hasOne(TfidfVector, { as: 'tfidfVector', foreignKey: 'ticketId' });

export default TfidfVector;
