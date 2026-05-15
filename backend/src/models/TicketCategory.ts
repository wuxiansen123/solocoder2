import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

interface TicketCategoryAttributes {
  id: string;
  name: string;
  parentId?: string;
  description?: string;
  sortOrder: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface TicketCategoryCreationAttributes extends Optional<TicketCategoryAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isActive' | 'sortOrder'> {}

class TicketCategory extends Model<TicketCategoryAttributes, TicketCategoryCreationAttributes> implements TicketCategoryAttributes {
  public id!: string;
  public name!: string;
  public parentId?: string;
  public description?: string;
  public sortOrder!: number;
  public isActive!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

TicketCategory.init(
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
        model: 'ticket_categories',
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
    tableName: 'ticket_categories',
    timestamps: true,
    underscored: true,
  }
);

TicketCategory.hasMany(TicketCategory, { as: 'children', foreignKey: 'parentId' });
TicketCategory.belongsTo(TicketCategory, { as: 'parent', foreignKey: 'parentId' });

export default TicketCategory;
