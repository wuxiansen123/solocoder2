import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

type TeamRole = 'admin' | 'editor' | 'viewer';

class TeamMember extends Model {
  public id!: string;
  public team_id!: string;
  public user_id!: string;
  public role!: TeamRole;
  public readonly joined_at!: Date;
}

TeamMember.init(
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
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    role: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'viewer',
      validate: {
        isIn: [['admin', 'editor', 'viewer']],
      },
    },
  },
  {
    sequelize,
    modelName: 'TeamMember',
    tableName: 'team_members',
    timestamps: true,
    underscored: true,
    createdAt: 'joined_at',
    updatedAt: false,
    indexes: [
      {
        unique: true,
        fields: ['team_id', 'user_id'],
      },
    ],
  }
);

export default TeamMember;
