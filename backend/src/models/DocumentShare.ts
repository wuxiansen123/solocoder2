import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

type AccessLevel = 'view' | 'edit' | 'comment';

class DocumentShare extends Model {
  public id!: string;
  public document_id!: string;
  public share_token!: string;
  public access_level!: AccessLevel;
  public password_hash!: string | null;
  public expires_at!: Date | null;
  public is_active!: boolean;
  public views_count!: number;
  public created_by!: string;
  public readonly created_at!: Date;
}

DocumentShare.init(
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
    share_token: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    access_level: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'view',
      validate: {
        isIn: [['view', 'edit', 'comment']],
      },
    },
    password_hash: {
      type: DataTypes.STRING(255),
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    is_active: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: true,
    },
    views_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
  },
  {
    sequelize,
    modelName: 'DocumentShare',
    tableName: 'document_shares',
    timestamps: true,
    underscored: true,
    updatedAt: false,
  }
);

export default DocumentShare;
