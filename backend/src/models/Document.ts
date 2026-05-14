import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

type Block = {
  id: string;
  type: string;
  text?: string;
  [key: string]: any;
};

class Document extends Model {
  public id!: string;
  public team_id!: string;
  public parent_id!: string | null;
  public title!: string;
  public slug!: string | null;
  public content!: Block[];
  public position!: number;
  public is_starred!: boolean;
  public is_deleted!: boolean;
  public deleted_at!: Date | null;
  public deleted_by!: string | null;
  public created_by!: string;
  public last_edited_by!: string | null;
  public last_edited_at!: Date | null;
  public readonly created_at!: Date;
  public readonly updated_at!: Date;
}

Document.init(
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
    parent_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'documents',
        key: 'id',
      },
    },
    title: {
      type: DataTypes.STRING(500),
      allowNull: false,
    },
    slug: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    content: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    position: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
    },
    is_starred: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    is_deleted: {
      type: DataTypes.BOOLEAN,
      allowNull: false,
      defaultValue: false,
    },
    deleted_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    deleted_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    created_by: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    last_edited_by: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    last_edited_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
  },
  {
    sequelize,
    modelName: 'Document',
    tableName: 'documents',
    timestamps: true,
    underscored: true,
    paranoid: false,
  }
);

export default Document;
