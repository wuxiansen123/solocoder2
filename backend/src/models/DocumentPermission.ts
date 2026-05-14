import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

type PermissionType = 'view' | 'edit' | 'comment' | 'manage';

class DocumentPermission extends Model {
  public id!: string;
  public document_id!: string;
  public user_id!: string | null;
  public team_id!: string | null;
  public permission_type!: PermissionType;
  public is_inherited!: boolean;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

DocumentPermission.init(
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
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    team_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'teams',
        key: 'id',
      },
    },
    permission_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['view', 'edit', 'comment', 'manage']],
      },
    },
    is_inherited: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
  },
  {
    sequelize,
    modelName: 'DocumentPermission',
    tableName: 'document_permissions',
    timestamps: true,
    underscored: true,
    indexes: [
      {
        unique: true,
        fields: ['document_id', 'user_id'],
      },
      {
        unique: true,
        fields: ['document_id', 'team_id'],
      },
    ],
  }
);

export default DocumentPermission;
