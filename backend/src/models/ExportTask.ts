import { DataTypes, Model } from 'sequelize';
import sequelize from '../config/database';

type ExportType = 'markdown' | 'pdf' | 'zip';
type ExportStatus = 'pending' | 'processing' | 'completed' | 'failed';

class ExportTask extends Model {
  public id!: string;
  public user_id!: string;
  public team_id!: string;
  public document_id!: string | null;
  public export_type!: ExportType;
  public status!: ExportStatus;
  public file_path!: string | null;
  public error_message!: string | null;
  public expires_at!: Date;
  public readonly created_at!: Date;
}

ExportTask.init(
  {
    id: {
      type: DataTypes.UUID,
      defaultValue: DataTypes.UUIDV4,
      primaryKey: true,
    },
    user_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'users',
        key: 'id',
      },
    },
    team_id: {
      type: DataTypes.UUID,
      allowNull: false,
      references: {
        model: 'teams',
        key: 'id',
      },
    },
    document_id: {
      type: DataTypes.UUID,
      allowNull: true,
      references: {
        model: 'documents',
        key: 'id',
      },
    },
    export_type: {
      type: DataTypes.STRING(20),
      allowNull: false,
      validate: {
        isIn: [['markdown', 'pdf', 'zip']],
      },
    },
    status: {
      type: DataTypes.STRING(20),
      allowNull: false,
      defaultValue: 'pending',
      validate: {
        isIn: [['pending', 'processing', 'completed', 'failed']],
      },
    },
    file_path: {
      type: DataTypes.STRING(500),
      allowNull: true,
    },
    error_message: {
      type: DataTypes.TEXT,
      allowNull: true,
    },
    expires_at: {
      type: DataTypes.DATE,
      allowNull: false,
    },
  },
  {
    sequelize,
    modelName: 'ExportTask',
    tableName: 'export_tasks',
    timestamps: true,
    underscored: true,
    updatedAt: false,
  }
);

export default ExportTask;
