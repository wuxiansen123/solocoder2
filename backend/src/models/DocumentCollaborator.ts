import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

class DocumentCollaborator extends Model {
  public id!: string;
  public document_id!: string;
  public user_id!: string;
  public cursor_position!: any | null;
  public selection!: any | null;
  public color!: string;
  public readonly joined_at!: Date;
  public last_activity_at!: Date;
}

DocumentCollaborator.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    document_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'documents',
        key: 'id',
      },
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    cursor_position: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    selection: {
      type: DataTypes.JSONB,
      allowNull: true,
    },
    color: {
      type: DataTypes.STRING(7),
      allowNull: false,
      defaultValue: '#3B82F6',
    },
    last_activity_at: {
      type: DataTypes.DATE,
      allowNull: false,
      defaultValue: DataTypes.NOW,
    },
  },
  {
    sequelize,
    modelName: 'DocumentCollaborator',
    tableName: 'document_collaborators',
    timestamps: true,
    underscored: true,
    createdAt: 'joined_at',
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['document_id', 'user_id'],
      },
    ],
  }
);

export default DocumentCollaborator;
