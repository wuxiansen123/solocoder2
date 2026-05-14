import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

class TeamInvitation extends Model {
  public id!: string;
  public team_id!: string;
  public token!: string;
  public expires_at!: Date | null;
  public max_uses!: number | null;
  public used_count!: number;
  public created_by!: string;
  public readonly created_at!: Date;
}

TeamInvitation.init(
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
    token: {
      type: DataTypes.STRING(64),
      allowNull: false,
      unique: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: true,
    },
    max_uses: {
      type: DataTypes.INTEGER,
      allowNull: true,
    },
    used_count: {
      type: DataTypes.INTEGER,
      allowNull: false,
      defaultValue: 0,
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
    modelName: 'TeamInvitation',
    tableName: 'team_invitations',
    timestamps: true,
    underscored: true,
    updatedAt: false,
  }
);

export default TeamInvitation;
