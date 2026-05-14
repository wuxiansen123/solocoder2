import { Model, DataTypes, Sequelize } from 'sequelize';

export type NotificationType = 
  | 'mention' 
  | 'comment_reply' 
  | 'document_share' 
  | 'permission_change' 
  | 'document_deleted' 
  | 'team_invite';

export interface NotificationAttributes {
  id: string;
  notificationType: NotificationType;
  userId: string;
  documentId?: string;
  commentId?: string;
  teamId?: string;
  title: string;
  content?: string;
  data?: any;
  actionUrl?: string;
  isRead: boolean;
  readAt?: Date;
  createdAt: Date;
}

export class Notification extends Model<NotificationAttributes, Partial<NotificationAttributes>> implements NotificationAttributes {
  public id!: string;
  public notificationType!: NotificationType;
  public userId!: string;
  public documentId?: string;
  public commentId?: string;
  public teamId?: string;
  public title!: string;
  public content?: string;
  public data?: any;
  public actionUrl?: string;
  public isRead!: boolean;
  public readAt?: Date;
  public createdAt!: Date;

  public static associate(models: any) {
    Notification.belongsTo(models.User, {
      foreignKey: 'userId',
      as: 'user'
    });
    Notification.belongsTo(models.Document, {
      foreignKey: 'documentId',
      as: 'document'
    });
  }
}

export function initNotification(sequelize: Sequelize): typeof Notification {
  Notification.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      notificationType: {
        type: DataTypes.STRING(50),
        allowNull: false,
        field: 'notification_type',
        validate: {
          isIn: [[
            'mention', 'comment_reply', 'document_share', 
            'permission_change', 'document_deleted', 'team_invite'
          ]]
        }
      },
      userId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'user_id',
        references: {
          model: 'users',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      documentId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'document_id',
        references: {
          model: 'documents',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      commentId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'comment_id',
        references: {
          model: 'document_comments',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      teamId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'team_id',
        references: {
          model: 'teams',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      title: {
        type: DataTypes.STRING(200),
        allowNull: false
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: true
      },
      data: {
        type: DataTypes.JSONB,
        allowNull: true
      },
      actionUrl: {
        type: DataTypes.STRING(500),
        allowNull: true,
        field: 'action_url'
      },
      isRead: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: 'is_read'
      },
      readAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'read_at'
      }
    },
    {
      sequelize,
      modelName: 'Notification',
      tableName: 'notifications',
      updatedAt: false,
      indexes: [
        { fields: ['user_id'] },
        { fields: ['notification_type'] },
        { fields: ['is_read'] },
        { fields: ['created_at'] },
        { fields: ['user_id', 'is_read'] }
      ]
    }
  );

  return Notification;
}
