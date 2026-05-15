import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import Ticket from './Ticket';
import User from './User';

interface ReplyRecommendationAttributes {
    id: string;
    sourceTicketId: string;
    targetTicketId: string;
    contentSummary: string;
    similarityScore: number;
    status: 'suggested' | 'accepted' | 'rejected';
    createdBy?: string;
    createdAt: Date;
    updatedAt: Date;
}

interface ReplyRecommendationCreationAttributes extends Optional<ReplyRecommendationAttributes, 'id' | 'createdAt' | 'updatedAt' | 'status'> {}

class ReplyRecommendation extends Model<ReplyRecommendationAttributes, ReplyRecommendationCreationAttributes> implements ReplyRecommendationAttributes {
    public id!: string;
    public sourceTicketId!: string;
    public targetTicketId!: string;
    public contentSummary!: string;
    public similarityScore!: number;
    public status!: 'suggested' | 'accepted' | 'rejected';
    public createdBy?: string;
    public readonly createdAt!: Date;
    public readonly updatedAt!: Date;
}

ReplyRecommendation.init(
    {
        id: {
            type: DataTypes.UUID,
            defaultValue: DataTypes.UUIDV4,
            primaryKey: true,
        },
        sourceTicketId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: 'source_ticket_id',
            references: {
                model: 'tickets',
                key: 'id',
            },
        },
        targetTicketId: {
            type: DataTypes.UUID,
            allowNull: false,
            field: 'target_ticket_id',
            references: {
                model: 'tickets',
                key: 'id',
            },
        },
        contentSummary: {
            type: DataTypes.STRING(500),
            allowNull: false,
            field: 'content_summary',
        },
        similarityScore: {
            type: DataTypes.DECIMAL(5, 4),
            allowNull: false,
            field: 'similarity_score',
        },
        status: {
            type: DataTypes.STRING(20),
            allowNull: false,
            defaultValue: 'suggested',
            validate: {
                isIn: [['suggested', 'accepted', 'rejected']],
            },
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
        tableName: 'reply_recommendations',
        timestamps: true,
        underscored: true,
        indexes: [
            { fields: ['target_ticket_id'] },
            { fields: ['similarity_score'] },
            { fields: ['status'] },
        ],
    }
);

ReplyRecommendation.belongsTo(Ticket, { as: 'sourceTicket', foreignKey: 'sourceTicketId' });
ReplyRecommendation.belongsTo(Ticket, { as: 'targetTicket', foreignKey: 'targetTicketId' });
ReplyRecommendation.belongsTo(User, { as: 'creator', foreignKey: 'createdBy' });

export default ReplyRecommendation;
