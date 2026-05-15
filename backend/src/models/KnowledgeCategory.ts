import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

interface KnowledgeCategoryAttributes {
  id: string;
  name: string;
  parentId?: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface KnowledgeCategoryCreationAttributes extends Optional<KnowledgeCategoryAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isActive' | 'sortOrder'> {}

class KnowledgeCategory extends Model<KnowledgeCategoryAttributes, KnowledgeCategoryCreationAttributes> implements KnowledgeCategoryAttributes {
  public id!: string;
  public name!: string;
  public parentId?: string;
  public description?: string;
  public sortOrder!: number;
  public isActive!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

KnowledgeCategory.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    name: {
      type: DataTypes.STRING(100),
      allowNull: false,
    },
    parentId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'parent_id',
      references: {
        model: 'knowledge_categories',
        key: 'id',
      },
    },
    description: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    sortOrder: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'sort_order',
    },
    isActive: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_active',
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
    updatedAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'updated_at',
    },
  },
  {
    sequelize,
    tableName: 'knowledge_categories',
    timestamps: true,
    underscored: true,
  }
);

KnowledgeCategory.hasMany(KnowledgeCategory, { as: 'children', foreignKey: 'parentId' });
KnowledgeCategory.belongsTo(KnowledgeCategory, { as: 'parent', foreignKey: 'parentId' });

export default KnowledgeCategory;
