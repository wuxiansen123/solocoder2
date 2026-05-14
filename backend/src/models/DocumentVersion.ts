import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

type Block = {
  id: string;
  type: string;
  [key: string]: any;
};

class DocumentVersion extends Model {
  public id!: string;
  public document_id!: string;
  public version!: number;
  public content!: Block[];
  public created_by!: string;
  public readonly created_at!: Date;
}

DocumentVersion.init(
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
    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
    content: {
      type: DataTypes.JSONB,
      allowNull: false,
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
    modelName: 'DocumentVersion',
    tableName: 'document_versions',
    timestamps: true,
    underscored: true,
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['document_id', 'version'],
      },
    ],
  }
);

export default DocumentVersion;
