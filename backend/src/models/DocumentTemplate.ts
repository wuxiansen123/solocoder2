import { Model, DataTypes, Sequelize } from 'sequelize';

export interface DocumentTemplateAttributes {
  id: string;
  templateType: 'team' | 'public';
  teamId?: string;
  name: string;
  description?: string;
  category?: string;
  content: any[];
  thumbnailUrl?: string;
  sourceDocumentId?: string;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export class DocumentTemplate extends Model<DocumentTemplateAttributes, Partial<DocumentTemplateAttributes>> implements DocumentTemplateAttributes {
  public id!: string;
  public templateType!: 'team' | 'public';
  public teamId?: string;
  public name!: string;
  public description?: string;
  public category?: string;
  public content!: any[];
  public thumbnailUrl?: string;
  public sourceDocumentId?: string;
  public createdBy!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
  public deletedAt?: Date;

  public static associate(models: any) {
    DocumentTemplate.belongsTo(models.Team, {
      foreignKey: 'teamId',
      as: 'team'
    });
    DocumentTemplate.belongsTo(models.User, {
      foreignKey: 'createdBy',
      as: 'creator'
    });
    DocumentTemplate.belongsTo(models.Document, {
      foreignKey: 'sourceDocumentId',
      as: 'sourceDocument'
    });
  }
}

export function initDocumentTemplate(sequelize: Sequelize): typeof DocumentTemplate {
  DocumentTemplate.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      templateType: {
        type: DataTypes.STRING(20),
        allowNull: false,
        field: 'template_type',
        validate: {
          isIn: [['team', 'public']]
        }
      },
      teamId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'team_id',
        references: {
          model: 'teams',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      name: {
        type: DataTypes.STRING(200),
        allowNull: false
      },
      description: {
        type: DataTypes.TEXT,
        allowNull: true
      },
      category: {
        type: DataTypes.STRING(100),
        allowNull: true
      },
      content: {
        type: DataTypes.JSONB,
        allowNull: false,
        defaultValue: []
      },
      thumbnailUrl: {
        type: DataTypes.STRING(500),
        allowNull: true,
        field: 'thumbnail_url'
      },
      sourceDocumentId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'source_document_id',
        references: {
          model: 'documents',
          key: 'id'
        },
        onDelete: 'SET NULL'
      },
      createdBy: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'created_by',
        references: {
          model: 'users',
          key: 'id'
        }
      }
    },
    {
      sequelize,
      modelName: 'DocumentTemplate',
      tableName: 'document_templates',
      paranoid: true,
      timestamps: true,
      indexes: [
        { fields: ['template_type'] },
        { fields: ['team_id'] },
        { fields: ['category'] },
        { fields: ['created_by'] }
      ]
    }
  );

  return DocumentTemplate;
}
