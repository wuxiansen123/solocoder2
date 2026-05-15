import { DataTypes, Model, Optional } from 'sequelize';
import sequelize from '../config/database';
import User from './User';

interface AgentSkillAttributes {
  id: string;
  userId: string;
  skillTag: string;
  proficiencyLevel: number;
  createdAt: Date;
}

interface AgentSkillCreationAttributes extends Optional<AgentSkillAttributes, 'id' | 'createdAt' | 'proficiencyLevel'> {}

class AgentSkill extends Model<AgentSkillAttributes, AgentSkillCreationAttributes> implements AgentSkillAttributes {
  public id!: string;
  public userId!: string;
  public skillTag!: string;
  public proficiencyLevel!: number;
  public readonly createdAt!: Date;
}

AgentSkill.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    userId: {
      type: DataTypes.UUID,
      allowNull: false,
      field: 'user_id',
      references: {
        model: 'users',
        key: 'id',
      },
    },
    skillTag: {
      type: DataTypes.STRING(50),
      allowNull: false,
      field: 'skill_tag',
    },
    proficiencyLevel: {
      type: DataTypes.INTEGER,
      defaultValue: 1,
      validate: {
        min: 1,
        max: 5,
      },
      field: 'proficiency_level',
    },
    createdAt: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW,
      field: 'created_at',
    },
  },
  {
    sequelize,
    tableName: 'agent_skills',
    timestamps: false,
    underscored: true,
    indexes: [
      { fields: ['user_id', 'skill_tag'], unique: true },
    ],
  }
);

AgentSkill.belongsTo(User, { as: 'user', foreignKey: 'userId' });
User.hasMany(AgentSkill, { as: 'skills', foreignKey: 'userId' });

export default AgentSkill;
