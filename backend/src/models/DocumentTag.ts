import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

class DocumentTag extends Model {
  public id!: string;
  public document_id!: string;
  public tag_id!: string;
  public readonly created_at!: Date;
}

DocumentTag.init(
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
    tag_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'tags',
        key: 'id',
      },
    },
  },
  {
    sequelize,
    modelName: 'DocumentTag',
    tableName: 'document_tags',
    timestamps: true,
    underscored: true,
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['document_id', 'tag_id'],
      },
    ],
  }
);

export default DocumentTag;
