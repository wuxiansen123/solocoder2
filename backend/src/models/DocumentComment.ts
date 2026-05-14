import { Model, DataTypes, Sequelize } from 'sequelize';

export interface DocumentCommentAttributes {
  id: string;
  documentId: string;
  commentType: 'document' | 'block';
  blockId?: string;
  anchorStartOffset?: number;
  anchorEndOffset?: number;
  anchorText?: string;
  parentId?: string;
  depth: number;
  content: string;
  contentHtml?: string;
  isResolved: boolean;
  resolvedBy?: string;
  resolvedAt?: Date;
  createdBy: string;
  createdAt: Date;
  updatedAt: Date;
  deletedAt?: Date;
}

export class DocumentComment extends Model<DocumentCommentAttributes, Partial<DocumentCommentAttributes>> implements DocumentCommentAttributes {
  public id!: string;
  public documentId!: string;
  public commentType!: 'document' | 'block';
  public blockId?: string;
  public anchorStartOffset?: number;
  public anchorEndOffset?: number;
  public anchorText?: string;
  public parentId?: string;
  public depth!: number;
  public content!: string;
  public contentHtml?: string;
  public isResolved!: boolean;
  public resolvedBy?: string;
  public resolvedAt?: Date;
  public createdBy!: string;
  public createdAt!: Date;
  public updatedAt!: Date;
  public deletedAt?: Date;

  public static associate(models: any) {
    DocumentComment.belongsTo(models.Document, {
      foreignKey: 'documentId',
      as: 'document'
    });
    DocumentComment.belongsTo(models.User, {
      foreignKey: 'createdBy',
      as: 'creator'
    });
    DocumentComment.belongsTo(models.User, {
      foreignKey: 'resolvedBy',
      as: 'resolver'
    });
    DocumentComment.belongsTo(DocumentComment, {
      foreignKey: 'parentId',
      as: 'parentComment'
    });
    DocumentComment.hasMany(DocumentComment, {
      foreignKey: 'parentId',
      as: 'replies'
    });
  }
}

export function initDocumentComment(sequelize: Sequelize): typeof DocumentComment {
  DocumentComment.init(
    {
      id: {
        type: DataTypes.UUID,
        defaultValue: DataTypes.UUIDV4,
        primaryKey: true
      },
      documentId: {
        type: DataTypes.UUID,
        allowNull: false,
        field: 'document_id',
        references: {
          model: 'documents',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      commentType: {
        type: DataTypes.STRING(20),
        allowNull: false,
        field: 'comment_type',
        validate: {
          isIn: [['document', 'block']]
        }
      },
      blockId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'block_id'
      },
      anchorStartOffset: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'anchor_start_offset'
      },
      anchorEndOffset: {
        type: DataTypes.INTEGER,
        allowNull: true,
        field: 'anchor_end_offset'
      },
      anchorText: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'anchor_text'
      },
      parentId: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'parent_id',
        references: {
          model: 'document_comments',
          key: 'id'
        },
        onDelete: 'CASCADE'
      },
      depth: {
        type: DataTypes.INTEGER,
        allowNull: false,
        defaultValue: 0,
        validate: {
          max: 3
        }
      },
      content: {
        type: DataTypes.TEXT,
        allowNull: false
      },
      contentHtml: {
        type: DataTypes.TEXT,
        allowNull: true,
        field: 'content_html'
      },
      isResolved: {
        type: DataTypes.BOOLEAN,
        allowNull: false,
        defaultValue: false,
        field: 'is_resolved'
      },
      resolvedBy: {
        type: DataTypes.UUID,
        allowNull: true,
        field: 'resolved_by',
        references: {
          model: 'users',
          key: 'id'
        }
      },
      resolvedAt: {
        type: DataTypes.DATE,
        allowNull: true,
        field: 'resolved_at'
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
      modelName: 'DocumentComment',
      tableName: 'document_comments',
      paranoid: true,
      timestamps: true,
      indexes: [
        { fields: ['document_id'] },
        { fields: ['block_id'] },
        { fields: ['parent_id'] },
        { fields: ['created_by'] },
        { fields: ['is_resolved'] },
        { fields: ['created_at'] }
      ]
    }
  );

  return DocumentComment;
}
