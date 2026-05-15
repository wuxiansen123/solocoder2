import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';
import Ticket from './Ticket';

interface AssignmentNotificationAttributes {
  id: string;
  ticketId: string;
  ticketNumber: string;
  reason: string;
  assigneeId?: string;
  isRead: boolean;
  createdAt: Date;
}

interface AssignmentNotificationCreationAttributes extends Optional<AssignmentNotificationAttributes, 'id' | 'createdAt' | 'isRead'> {}

class AssignmentNotification extends Model<AssignmentNotificationAttributes, AssignmentNotificationCreationAttributes> implements AssignmentNotificationAttributes {
  public id!: string;
  public ticketId!: string;
  public ticketNumber!: string;
  public reason!: string;
  public assigneeId?: string;
  public isRead!: boolean;
  public readonly createdAt!: Date;
}

AssignmentNotification.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    ticketId: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'tickets',
        key: 'id',
      },
      field: 'ticket_id',
      onDelete: 'CASCADE',
    },
    ticketNumber: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'ticket_number',
    },
    reason: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    assigneeId: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
      field: 'assignee_id',
      onDelete: 'CASCADE',
    },
    isRead: {
      type: DataTypes.BOOLEAN,
      defaultValue: false,
      field: 'is_read',
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'assignment_notifications',
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ['ticket_id'] },
      { fields: ['assignee_id'] },
      { fields: ['is_read'] },
    ],
  }
);

AssignmentNotification.belongsTo(Ticket, { as: 'ticket', foreignKey: 'ticketId' });
AssignmentNotification.belongsTo(User, { as: 'assignee', foreignKey: 'assigneeId' });

export default AssignmentNotification;
