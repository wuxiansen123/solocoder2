import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

class Tag extends Model {
  public id!: string;
  public team_id!: string;
  public name!: string;
  public color!: string;
  public created_by!: string;
  public readonly created_at!: Date;
}

Tag.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    team_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'teams',
        key: 'id',
      },
    },
    name: {
      type: DataTypes.STRING(50),
      allowNull: false,
    },
    color: {
      type: DataTypes.STRING(7),
      allowNull: false,
      defaultValue: '#3B82F6',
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
    modelName: 'Tag',
    tableName: 'tags',
    timestamps: true,
    underscored: true,
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['team_id', 'name'],
      },
    ],
  }
);

export default Tag;
