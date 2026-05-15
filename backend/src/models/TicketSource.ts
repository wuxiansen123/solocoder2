import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import Ticket from './Ticket';

interface TicketSourceAttributes {
  id: string;
  ticketId: string;
  sourceChannel: string;
  rawMessage: Record<string, any>;
  messageId?: string;
  threadId?: string;
  receivedAt: Date;
}

interface TicketSourceCreationAttributes extends Optional<TicketSourceAttributes, 'id' | 'receivedAt'> {}

class TicketSource extends Model<TicketSourceAttributes, TicketSourceCreationAttributes> implements TicketSourceAttributes {
  public id!: string;
  public ticketId!: string;
  public sourceChannel!: string;
  public rawMessage!: Record<string, any>;
  public messageId?: string;
  public threadId?: string;
  public readonly receivedAt!: Date;
}

TicketSource.init(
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
    sourceChannel: {
      type: DataTypes.STRING(20),
      allowNull: false,
      field: 'source_channel',
    },
    rawMessage: {
      type: DataTypes.JSONB,
      allowNull: false,
      field: 'raw_message',
    },
    messageId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'message_id',
    },
    threadId: {
      type: DataTypes.STRING(255),
      allowNull: true,
      field: 'thread_id',
    },
    receivedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'received_at',
    },
  },
  {
    sequelize,
    tableName: 'ticket_sources',
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ['thread_id'] },
      { fields: ['source_channel', 'message_id'], unique: true },
    ],
  }
);

TicketSource.belongsTo(Ticket, { as: 'ticket', foreignKey: 'ticketId' });
Ticket.hasMany(TicketSource, { as: 'sources', foreignKey: 'ticketId' });

export default TicketSource;
