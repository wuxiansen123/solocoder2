import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';
import KnowledgeCategory from './KnowledgeCategory';

interface KnowledgeArticleAttributes {
  id: string;
  title: string;
  content: string;
  categoryId?: string;
  tags: string[];
  status: 'draft' | 'published' | 'archived';
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  authorId?: string;
  searchVector?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface KnowledgeArticleCreationAttributes extends Optional<KnowledgeArticleAttributes, 'id' | 'createdAt' | 'updatedAt' | 'tags' | 'status' | 'viewCount' | 'helpfulCount' | 'notHelpfulCount'> {}

class KnowledgeArticle extends Model<KnowledgeArticleAttributes, KnowledgeArticleCreationAttributes> implements KnowledgeArticleAttributes {
  public id!: string;
  public title!: string;
  public content!: string;
  public categoryId?: string;
  public tags!: string[];
  public status!: 'draft' | 'published' | 'archived';
  public viewCount!: number;
  public helpfulCount!: number;
  public notHelpfulCount!: number;
  public authorId?: string;
  public searchVector?: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

KnowledgeArticle.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    title: {
      type: DataTypes.STRING(255),
      allowNull: false,
    },
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    categoryId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'category_id',
      references: {
        model: 'knowledge_categories',
        key: 'id',
      },
    },
    tags: {
      type: DataTypes.JSONB,
      defaultValue: [],
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'draft',
      validate: {
        isIn: [['draft', 'published', 'archived']],
      },
    },
    viewCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'view_count',
    },
    helpfulCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'helpful_count',
    },
    notHelpfulCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'not_helpful_count',
    },
    authorId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'author_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    searchVector: {
      type: 'TSVECTOR',
      allowNull: true,
      field: 'search_vector',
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
    tableName: 'knowledge_articles',
    timestamps: true,
    underscored: true,
    indexes: [
      { fields: ['category_id'] },
      { fields: ['status'] },
      { fields: ['search_vector'], using: 'gin' },
    ],
  }
);

KnowledgeArticle.belongsTo(User, { as: 'author', foreignKey: 'authorId' });
KnowledgeArticle.belongsTo(KnowledgeCategory, { as: 'category', foreignKey: 'categoryId' });

export default KnowledgeArticle;
