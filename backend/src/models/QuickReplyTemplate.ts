import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';
import TicketCategory from './TicketCategory';

interface QuickReplyTemplateAttributes {
  id: string;
  name: string;
  content: string;
  categoryId?: string;
  createdBy?: string;
  isPublic: boolean;
  usageCount: number;
  createdAt: Date;
  updatedAt: Date;
}

interface QuickReplyTemplateCreationAttributes extends Optional<QuickReplyTemplateAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isPublic' | 'usageCount'> {}

class QuickReplyTemplate extends Model<QuickReplyTemplateAttributes, QuickReplyTemplateCreationAttributes> implements QuickReplyTemplateAttributes {
  public id!: string;
  public name!: string;
  public content!: string;
  public categoryId?: string;
  public createdBy?: string;
  public isPublic!: boolean;
  public usageCount!: number;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

QuickReplyTemplate.init(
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
    content: {
      type: DataTypes.TEXT,
      allowNull: false,
    },
    categoryId: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'category_id',
      references: {
        model: 'ticket_categories',
        key: 'id',
      },
    },
    createdBy: {
      type: DataTypes.UUID,
      allowNull: true,
      field: 'created_by',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    isPublic: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_public',
    },
    usageCount: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
      field: 'usage_count',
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
    tableName: 'quick_reply_templates',
    timestamps: true,
    underscored: true,
  }
);

QuickReplyTemplate.belongsTo(User, { as: 'creator', foreignKey: 'createdBy' });
QuickReplyTemplate.belongsTo(TicketCategory, { as: 'category', foreignKey: 'categoryId' });

export default QuickReplyTemplate;
