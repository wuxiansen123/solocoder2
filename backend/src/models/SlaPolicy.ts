import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';

interface SlaPolicyAttributes {
  id: string;
  name: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  firstResponseMinutes: number;
  resolutionMinutes: number;
  warningThreshold: number;
  isActive: boolean;
  createdAt: Date;
  updatedAt: Date;
}

interface SlaPolicyCreationAttributes extends Optional<SlaPolicyAttributes, 'id' | 'createdAt' | 'updatedAt' | 'isActive' | 'warningThreshold'> {}

class SlaPolicy extends Model<SlaPolicyAttributes, SlaPolicyCreationAttributes> implements SlaPolicyAttributes {
  public id!: string;
  public name!: string;
  public priority!: 'low' | 'medium' | 'high' | 'urgent';
  public firstResponseMinutes!: number;
  public resolutionMinutes!: number;
  public warningThreshold!: number;
  public isActive!: boolean;
  public readonly createdAt!: Date;
  public readonly updatedAt!: Date;
}

SlaPolicy.init(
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
    priority: {
      type: DataTypes.STRING(20),
      allowNull: false,
      unique: true,
      validate: {
        isIn: [['low', 'medium', 'high', 'urgent']],
      },
    },
    firstResponseMinutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'first_response_minutes',
    },
    resolutionMinutes: {
      type: DataTypes.INTEGER,
      allowNull: false,
      field: 'resolution_minutes',
    },
    warningThreshold: {
      type: DataTypes.INTEGER,
      defaultValue: 80,
      field: 'warning_threshold',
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
    tableName: 'sla_policies',
    timestamps: true,
    underscored: true,
  }
);

export default SlaPolicy;
