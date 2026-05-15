import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';
import Ticket from './Ticket';

interface NotificationAttributes {
  id: string;
  recipientId: string;
  notificationType: 'ticket_assigned' | 'ticket_unassigned' | 'new_reply' | 'sla_warning' | 'sla_breach' | 'ticket_escalated' | 'mention';
  title: string;
  content?: string;
  ticketId?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

interface NotificationCreationAttributes extends Optional<NotificationAttributes, 'id' | 'createdAt' | 'isRead'> {}

class Notification extends Model<NotificationAttributes, NotificationCreationAttributes> implements NotificationAttributes {
  public id!: string;
  public recipientId!: string;
  public notificationType!: 'ticket_assigned' | 'ticket_unassigned' | 'new_reply' | 'sla_warning' | 'sla_breach' | 'ticket_escalated' | 'mention';
  public title!: string;
  public content?: string;
  public ticketId?: string;
  public isRead!: boolean;
  public readAt?: Date;
  public readonly createdAt!: Date;
}

Notification.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    recipientId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'recipient_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    notificationType: {
      type: DataTypes.STRING(30),
      allowNull: false,
      field: 'notification_type',
      validate: {
        isIn: [['ticket_assigned', 'ticket_unassigned', 'new_reply', 'sla_warning', 'sla_breach', 'ticket_escalated', 'mention']],
      },
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    ticketId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'ticket_id',
      references: {
        model: 'tickets',
        key: 'id',
      },
    },
    isRead: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_read',
    },
    readAt: {
      type: DataTypes.DATE,
      allowNull: true,
      field: 'read_at',
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'notifications',
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ['recipient_id', 'created_at'] },
      { fields: ['recipient_id', 'is_read'], where: { is_read: false } },
    ],
  }
);

Notification.belongsTo(User, { as: 'recipient', foreignKey: 'recipientId' });
Notification.belongsTo(Ticket, { as: 'ticket', foreignKey: 'ticketId' });
User.hasMany(Notification, { as: 'notifications', foreignKey: 'recipientId' });

export default Notification;
