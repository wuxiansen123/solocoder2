import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import Ticket from './Ticket';
import User from './User';

interface TicketActivityAttributes {
  id: string;
  ticketId: string;
  activityType: 'created' | 'assigned' | 'unassigned' | 'note_added' | 'reply_added' | 'status_changed' | 'priority_changed' | 'category_changed' | 'tag_added' | 'tag_removed' | 'satisfaction_received';
  actorId?: string;
  oldValue?: string;
  newValue?: string;
  description?: string;
  metadata?: Record<string, any>;
  createdAt: Date;
}

interface TicketActivityCreationAttributes extends Optional<TicketActivityAttributes, 'id' | 'createdAt' | 'metadata'> {}

class TicketActivity extends Model<TicketActivityAttributes, TicketActivityCreationAttributes> implements TicketActivityAttributes {
  public id!: string;
  public ticketId!: string;
  public activityType!: 'created' | 'assigned' | 'unassigned' | 'note_added' | 'reply_added' | 'status_changed' | 'priority_changed' | 'category_changed' | 'tag_added' | 'tag_removed' | 'satisfaction_received';
  public actorId?: string;
  public oldValue?: string;
  public newValue?: string;
  public description?: string;
  public metadata?: Record<string, any>;
  public readonly createdAt!: Date;
}

TicketActivity.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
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
    activityType: {
      type: DataTypes.STRING(30),
      allowNull: false,
      field: 'activity_type',
      validate: {
        isIn: [['created', 'assigned', 'unassigned', 'note_added', 'reply_added', 'status_changed', 'priority_changed', 'category_changed', 'tag_added', 'tag_removed', 'satisfaction_received']],
      },
    },
    actorId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'actor_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    oldValue: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'old_value',
    },
    newValue: {
      type: DataTypes.TEXT,
      allowNull: true,
      field: 'new_value',
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    metadata: {
      type: DataTypes.JSONB,
      defaultValue: {},
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'ticket_activities',
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ['ticket_id', 'created_at'] },
    ],
  }
);

TicketActivity.belongsTo(Ticket, { as: 'ticket', foreignKey: 'ticketId' });
TicketActivity.belongsTo(User, { as: 'actor', foreignKey: 'actorId' });
Ticket.hasMany(TicketActivity, { as: 'activities', foreignKey: 'ticketId' });

export default TicketActivity;
