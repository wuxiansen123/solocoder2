import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

class Operation extends Model {
  public id!: string;
  public document_id!: string;
  public user_id!: string;
  public operation_type!: string;
  public operation_data!: any;
  public version!: number;
  public readonly created_at!: Date;
}

Operation.init(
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
    operation_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
    },
    operation_data: {
      type: DataTypes.JSONB,
      allowNull: false,
    },
    version: {
      type: DataTypes.INTEGER,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'Operation',
    tableName: 'operations',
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

export default Operation;
