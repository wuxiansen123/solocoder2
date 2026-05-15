import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';

interface AssignmentRuleAttributes {
  id: string;
  name: string;
  conditions: Array<{ field: string; operator: string; value: string }>;
  action: { type: string; userId?: string; teamId?: string };
  priority: number;
  isEnabled: boolean;
  createdBy?: string;
  createdAt: Date;
  updatedAt: Date;
}

interface AssignmentRuleCreationAttributes extends Optional<AssignmentRuleAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isEnabled' | 'priority'> {}

class AssignmentRule extends Model<AssignmentRuleAttributes, AssignmentRuleCreationAttributes> implements AssignmentRuleAttributes {
  public id!: string;
  public name!: string;
  public conditions!: Array<{ field: string; operator: string; value: string }>;
  public action!: { type: string; userId?: string; teamId?: string };
  public priority!: number;
  public isEnabled!: boolean;
  public createdBy?: string;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

AssignmentRule.init(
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
    conditions: {
      type: DataTypes.JSONB,
      allowNull: false,
      defaultValue: [],
    },
    action: {
      type: DataTypes.JSONB,
      allowNull: false,
    },
    priority: {
      type: DataTypes.INTEGER,
      defaultValue: 0,
    },
    isEnabled: {
      type: DataTypes.BOOLEAN,
      defaultValue: true,
      field: 'is_enabled',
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
    tableName: 'assignment_rules',
    timestamps: true,
    underscored: true,
  }
);

AssignmentRule.belongsTo(User, { as: 'creator', foreignKey: 'createdBy' });

export default AssignmentRule;
