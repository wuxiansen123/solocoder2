import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

class RecentDocument extends Model {
  public id!: string;
  public user_id!: string;
  public document_id!: string;
  public readonly opened_at!: Date;
}

RecentDocument.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    document_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'documents',
        key: 'id',
      },
    },
  },
  {
    sequelize,
    modelName: 'RecentDocument',
    tableName: 'recent_documents',
    timestamps: true,
    underscored: true,
    createdAt: 'opened_at',
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['user_id', 'document_id'],
      },
    ],
  }
);

export default RecentDocument;
