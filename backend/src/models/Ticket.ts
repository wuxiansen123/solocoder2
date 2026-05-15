import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';
import TicketCategory from './TicketCategory';

interface TicketAttributes {
  id: string;
  ticketNumber: string;
  title: string;
  description?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  customerCompany?: string;
  sourceChannel: 'email' | 'chat' | 'phone' | 'social' | 'api';
  categoryId?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'new' | 'unassigned' | 'in_progress' | 'waiting_on_customer' | 'resolved' | 'closed';
  assigneeId?: string;
  collaborators: string[];
  tags: string[];
  relatedTicketId?: string;
  firstResponseTime?: Date;
  resolutionTime?: Date;
  satisfactionScore?: number;
  satisfactionComment?: string;
  slaStatus: 'within' | 'warning' | 'breached';
  slaWarningSent: boolean;
  slaBreachSent: boolean;
  lastAssignedAt?: Date;
  assignCount: number;
  assignFailed: boolean;
  qualityScore: number;
  createdAt: Date;
  updatedAt: Date;
}

interface TicketCreationAttributes extends Optional<TicketAttributes, 'id' | 'createdAt' | 'updatedAt' | 'ticketNumber' | 'collaborators' | 'tags' | 'slaStatus' | 'slaWarningSent' | 'slaBreachSent' | 'priority' | 'status'> {}

class Ticket extends Model<TicketAttributes, TicketCreationAttributes> implements TicketAttributes {
  public id!: string;
  public ticketNumber!: string;
  public title!: string;
  public description?: string;
  public customerName?: string;
  public customerEmail?: string;
  public customerPhone?: string;
  public customerCompany?: string;
  public sourceChannel!: 'email' | 'chat' | 'phone' | 'social' | 'api';
  public categoryId?: string;
  public priority!: 'low' | 'medium' | 'high' | 'urgent';
  public status!: 'new' | 'unassigned' | 'in_progress' | 'waiting_on_customer' | 'resolved' | 'closed';
  public assigneeId?: string;
  public collaborators!: string[];
  public tags!: string[];
  public relatedTicketId?: string;
  public firstResponseTime?: Date;
  public resolutionTime?: Date;
  public satisfactionScore?: number;
  public satisfactionComment?: string;
  public slaStatus!: 'within' | 'warning' | 'breached';
  public slaWarningSent!: boolean;
  public slaBreachSent!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

Ticket.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    ticketNumber: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
      field: 'ticket_number',
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    customerName: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'customer_name',
    },
    customerEmail: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'customer_email',
    },
    customerPhone: {
      type: DataTypes.STRING(30),
      allowNull: true,
      field: 'customer_phone',
    },
    customerCompany: {
      type: DataTypes.STRING(100),
      allowNull: true,
      field: 'customer_company',
    },
    sourceChannel: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'email',
      field: 'source_channel',
      validate: {
        isIn: [['email', 'chat', 'phone', 'social', 'api']],
      },
    },
    categoryId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'category_id',
      references: {
        model: 'ticket_categories',
        key: 'id',
      },
    },
    priority: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'medium',
      validate: {
        isIn: [['low', 'medium', 'high', 'urgent']],
      },
    },
    status: {
      type: DataTypes.STRING(30),
      allowNull: false,
      defaultValue: 'new',
      validate: {
        isIn: [['new', 'unassigned', 'in_progress', 'waiting_on_customer', 'resolved', 'closed']],
      },
    },
    assigneeId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'assignee_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    collaborators: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    tags: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    relatedTicketId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'related_ticket_id',
      references: {
        model: 'tickets',
        key: 'id',
      },
    },
    firstResponseTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'first_response_time',
    },
    resolutionTime: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'resolution_time',
    },
    satisfactionScore: {
      type: DataTypes.INTEGER,
      allowNull: true,
      field: 'satisfaction_score',
      validate: {
        min: 1,
        max: 5,
      },
    },
    satisfactionComment: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'satisfaction_comment',
    },
    slaStatus: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'within',
      field: 'sla_status',
      validate: {
        isIn: [['within', 'warning', 'breached']],
      },
    },
    slaWarningSent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'sla_warning_sent',
    },
    slaBreachSent: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'sla_breach_sent',
    },
    lastAssignedAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'last_assigned_at',
    },
    assignCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'assign_count',
    },
    assignFailed: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'assign_failed',
    },
    qualityScore: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'quality_score',
      validate: {
        min: 0,
        max: 4,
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
    tableName: 'tickets',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['status'] },
      { fields: ['priority'] },
      { fields: ['assignee_id'] },
      { fields: ['created_at'] },
      { fields: ['source_channel'] },
      { fields: ['category_id'] },
      { fields: ['sla_status'] },
    ],
  }
);

Ticket.belongsTo(User, { as: 'assignee', foreignKey: 'assigneeId' });
Ticket.belongsTo(TicketCategory, { as: 'category', foreignKey: 'categoryId' });
Ticket.belongsTo(Ticket, { as: 'relatedTicket', foreignKey: 'relatedTicketId' });

export default Ticket;
