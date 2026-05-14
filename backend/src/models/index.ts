import User from './User';
import Team from './Team';
import TeamMember from './TeamMember';
import TeamInvitation from './TeamInvitation';
import Document from './Document';
import DocumentVersion from './DocumentVersion';
import DocumentPermission from './DocumentPermission';
import DocumentShare from './DocumentShare';
import DocumentTag from './DocumentTag';
import DocumentCollaborator from './DocumentCollaborator';
import Tag from './Tag';
import RecentDocument from './RecentDocument';
import File from './File';
import Operation from './Operation';
import ExportTask from './ExportTask';
import { DocumentComment, initDocumentComment } from './DocumentComment';
import { DocumentTemplate, initDocumentTemplate } from './DocumentTemplate';
import { Notification, initNotification } from './Notification';
import { Sequelize } from 'sequelize';

Team.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
User.hasMany(Team, { foreignKey: 'created_by' });

TeamMember.belongsTo(Team, { foreignKey: 'team_id' });
TeamMember.belongsTo(User, { foreignKey: 'user_id' });
Team.hasMany(TeamMember, { foreignKey: 'team_id' });
User.hasMany(TeamMember, { foreignKey: 'user_id' });

TeamInvitation.belongsTo(Team, { foreignKey: 'team_id' });
TeamInvitation.belongsTo(User, { foreignKey: 'created_by', as: 'inviter' });
Team.hasMany(TeamInvitation, { foreignKey: 'team_id' });

Document.belongsTo(Team, { foreignKey: 'team_id' });
Document.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Document.belongsTo(User, { foreignKey: 'last_edited_by', as: 'lastEditor' });
Document.belongsTo(Document, { foreignKey: 'parent_id', as: 'parent' });
Document.hasMany(Document, { foreignKey: 'parent_id', as: 'children' });
Team.hasMany(Document, { foreignKey: 'team_id' });

DocumentVersion.belongsTo(Document, { foreignKey: 'document_id' });
DocumentVersion.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Document.hasMany(DocumentVersion, { foreignKey: 'document_id' });

DocumentPermission.belongsTo(Document, { foreignKey: 'document_id' });
DocumentPermission.belongsTo(User, { foreignKey: 'user_id' });
DocumentPermission.belongsTo(Team, { foreignKey: 'team_id' });
Document.hasMany(DocumentPermission, { foreignKey: 'document_id' });

DocumentShare.belongsTo(Document, { foreignKey: 'document_id' });
DocumentShare.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Document.hasMany(DocumentShare, { foreignKey: 'document_id' });

DocumentTag.belongsTo(Document, { foreignKey: 'document_id' });
DocumentTag.belongsTo(Tag, { foreignKey: 'tag_id' });
Document.belongsToMany(Tag, { through: DocumentTag, foreignKey: 'document_id' });
Tag.belongsToMany(Document, { through: DocumentTag, foreignKey: 'tag_id' });

Tag.belongsTo(Team, { foreignKey: 'team_id' });
Tag.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
Team.hasMany(Tag, { foreignKey: 'team_id' });

RecentDocument.belongsTo(User, { foreignKey: 'user_id' });
RecentDocument.belongsTo(Document, { foreignKey: 'document_id' });
User.hasMany(RecentDocument, { foreignKey: 'user_id' });

File.belongsTo(Team, { foreignKey: 'team_id' });
File.belongsTo(Document, { foreignKey: 'document_id' });
File.belongsTo(User, { foreignKey: 'user_id', as: 'uploader' });
Team.hasMany(File, { foreignKey: 'team_id' });

Operation.belongsTo(Document, { foreignKey: 'document_id' });
Operation.belongsTo(User, { foreignKey: 'user_id' });
Document.hasMany(Operation, { foreignKey: 'document_id' });

DocumentCollaborator.belongsTo(Document, { foreignKey: 'document_id' });
DocumentCollaborator.belongsTo(User, { foreignKey: 'user_id' });
Document.hasMany(DocumentCollaborator, { foreignKey: 'document_id' });

ExportTask.belongsTo(User, { foreignKey: 'user_id' });
ExportTask.belongsTo(Team, { foreignKey: 'team_id' });
ExportTask.belongsTo(Document, { foreignKey: 'document_id' });
User.hasMany(ExportTask, { foreignKey: 'user_id' });

DocumentComment.belongsTo(Document, { foreignKey: 'document_id', as: 'document' });
DocumentComment.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
DocumentComment.belongsTo(DocumentComment, { foreignKey: 'parent_id', as: 'parentComment' });
DocumentComment.hasMany(DocumentComment, { foreignKey: 'parent_id', as: 'replies' });
Document.hasMany(DocumentComment, { foreignKey: 'document_id', as: 'comments' });

DocumentTemplate.belongsTo(Team, { foreignKey: 'team_id', as: 'team' });
DocumentTemplate.belongsTo(User, { foreignKey: 'created_by', as: 'creator' });
DocumentTemplate.belongsTo(Document, { foreignKey: 'source_document_id', as: 'sourceDocument' });

Notification.belongsTo(User, { foreignKey: 'user_id', as: 'user' });
Notification.belongsTo(Document, { foreignKey: 'document_id', as: 'document' });
User.hasMany(Notification, { foreignKey: 'user_id' });

export function initModels(sequelize: Sequelize) {
  initDocumentComment(sequelize);
  initDocumentTemplate(sequelize);
  initNotification(sequelize);
}

export {
  User,
  Team,
  TeamMember,
  TeamInvitation,
  Document,
  DocumentVersion,
  DocumentPermission,
  DocumentShare,
  DocumentTag,
  DocumentCollaborator,
  Tag,
  RecentDocument,
  File,
  Operation,
  ExportTask,
  DocumentComment,
  DocumentTemplate,
  Notification,
};
