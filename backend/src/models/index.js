const sequelize = require('../config/database');

const User = require('./User');
const Team = require('./Team');
const TeamMember = require('./TeamMember');
const TeamInvitation = require('./TeamInvitation');
const Form = require('./Form');
const FormVersion = require('./FormVersion');
const FormField = require('./FormField');
const Submission = require('./Submission');
const UploadedFile = require('./UploadedFile');
const RefreshToken = require('./RefreshToken');

const ApprovalFlow = require('./ApprovalFlow');
const ApprovalNode = require('./ApprovalNode');
const ApprovalLog = require('./ApprovalLog');

const WebhookLog = require('./WebhookLog');
const ScheduledExport = require('./ScheduledExport');
const ScheduledExportLog = require('./ScheduledExportLog');
const ApiToken = require('./ApiToken');
const Notification = require('./Notification');
const EmailLog = require('./EmailLog');
const ImportRecord = require('./ImportRecord');

User.hasMany(Team, {
  foreignKey: 'ownerId',
  as: 'ownedTeams',
});

User.hasMany(Form, {
  foreignKey: 'creatorId',
  as: 'createdForms',
});

User.hasMany(Submission, {
  foreignKey: 'submitterId',
  as: 'submissions',
});

User.hasMany(RefreshToken, {
  foreignKey: 'userId',
  as: 'refreshTokens',
});

User.hasMany(TeamInvitation, {
  foreignKey: 'invitedBy',
  as: 'sentInvitations',
});

User.hasMany(TeamInvitation, {
  foreignKey: 'usedBy',
  as: 'acceptedInvitations',
});

User.hasMany(ApprovalLog, {
  foreignKey: 'approverId',
  as: 'approvalLogs',
});

User.hasMany(Notification, {
  foreignKey: 'userId',
  as: 'notifications',
});

User.hasMany(ApiToken, {
  foreignKey: 'userId',
  as: 'apiTokens',
});

User.hasMany(EmailLog, {
  foreignKey: 'userId',
  as: 'emailLogs',
});

User.hasMany(ImportRecord, {
  foreignKey: 'userId',
  as: 'importRecords',
});

Team.belongsTo(User, {
  foreignKey: 'ownerId',
  as: 'owner',
});

Team.hasMany(TeamMember, {
  foreignKey: 'teamId',
  as: 'members',
});

Team.hasMany(TeamInvitation, {
  foreignKey: 'teamId',
  as: 'invitations',
});

Team.hasMany(Form, {
  foreignKey: 'teamId',
  as: 'forms',
});

Team.hasMany(ApiToken, {
  foreignKey: 'teamId',
  as: 'apiTokens',
});

TeamMember.belongsTo(Team, {
  foreignKey: 'teamId',
  as: 'team',
});

TeamMember.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

User.belongsToMany(Team, {
  through: TeamMember,
  foreignKey: 'userId',
  otherKey: 'teamId',
  as: 'teams',
});

TeamInvitation.belongsTo(Team, {
  foreignKey: 'teamId',
  as: 'team',
});

TeamInvitation.belongsTo(User, {
  foreignKey: 'invitedBy',
  as: 'inviter',
});

TeamInvitation.belongsTo(User, {
  foreignKey: 'usedBy',
  as: 'accepter',
});

Form.belongsTo(Team, {
  foreignKey: 'teamId',
  as: 'team',
});

Form.belongsTo(User, {
  foreignKey: 'creatorId',
  as: 'creator',
});

Form.hasMany(FormVersion, {
  foreignKey: 'formId',
  as: 'versions',
});

Form.hasMany(FormField, {
  foreignKey: 'formId',
  as: 'fields',
});

Form.hasMany(Submission, {
  foreignKey: 'formId',
  as: 'submissions',
});

Form.hasMany(ApprovalFlow, {
  foreignKey: 'formId',
  as: 'approvalFlows',
});

Form.hasMany(WebhookLog, {
  foreignKey: 'formId',
  as: 'webhookLogs',
});

Form.hasMany(ScheduledExport, {
  foreignKey: 'formId',
  as: 'scheduledExports',
});

Form.hasMany(UploadedFile, {
  foreignKey: 'formId',
  as: 'uploadedFiles',
});

Form.hasMany(EmailLog, {
  foreignKey: 'formId',
  as: 'emailLogs',
});

Form.hasMany(ImportRecord, {
  foreignKey: 'formId',
  as: 'importRecords',
});

FormVersion.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

FormVersion.belongsTo(User, {
  foreignKey: 'createdBy',
  as: 'creator',
});

FormVersion.hasMany(FormField, {
  foreignKey: 'formId',
  sourceKey: 'formId',
  as: 'fields',
  scope: {
    versionNumber: sequelize.where(
      sequelize.col('FormField.version_number'),
      '=',
      sequelize.col('FormVersion.version_number')
    ),
  },
});

FormField.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

Submission.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

Submission.belongsTo(User, {
  foreignKey: 'submitterId',
  as: 'submitter',
});

Submission.hasMany(UploadedFile, {
  foreignKey: 'submissionId',
  as: 'files',
});

Submission.hasMany(ApprovalLog, {
  foreignKey: 'submissionId',
  as: 'approvalLogs',
});

Submission.hasMany(WebhookLog, {
  foreignKey: 'submissionId',
  as: 'webhookLogs',
});

Submission.hasMany(EmailLog, {
  foreignKey: 'submissionId',
  as: 'emailLogs',
});

UploadedFile.belongsTo(Submission, {
  foreignKey: 'submissionId',
  as: 'submission',
});

UploadedFile.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

UploadedFile.belongsTo(User, {
  foreignKey: 'uploaderId',
  as: 'uploader',
});

RefreshToken.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

ApprovalFlow.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

ApprovalFlow.hasMany(ApprovalNode, {
  foreignKey: 'flowId',
  as: 'nodes',
});

ApprovalNode.belongsTo(ApprovalFlow, {
  foreignKey: 'flowId',
  as: 'flow',
});

ApprovalNode.belongsTo(User, {
  foreignKey: 'approverId',
  as: 'approver',
});

ApprovalNode.hasMany(ApprovalLog, {
  foreignKey: 'nodeId',
  as: 'logs',
});

ApprovalLog.belongsTo(Submission, {
  foreignKey: 'submissionId',
  as: 'submission',
});

ApprovalLog.belongsTo(ApprovalNode, {
  foreignKey: 'nodeId',
  as: 'node',
});

ApprovalLog.belongsTo(User, {
  foreignKey: 'approverId',
  as: 'approver',
});

WebhookLog.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

WebhookLog.belongsTo(Submission, {
  foreignKey: 'submissionId',
  as: 'submission',
});

ScheduledExport.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

ScheduledExport.belongsTo(User, {
  foreignKey: 'createdBy',
  as: 'creator',
});

ScheduledExport.hasMany(ScheduledExportLog, {
  foreignKey: 'exportId',
  as: 'logs',
});

ScheduledExportLog.belongsTo(ScheduledExport, {
  foreignKey: 'exportId',
  as: 'export',
});

ApiToken.belongsTo(Team, {
  foreignKey: 'teamId',
  as: 'team',
});

ApiToken.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

Notification.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

EmailLog.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

EmailLog.belongsTo(Submission, {
  foreignKey: 'submissionId',
  as: 'submission',
});

EmailLog.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

ImportRecord.belongsTo(Form, {
  foreignKey: 'formId',
  as: 'form',
});

ImportRecord.belongsTo(User, {
  foreignKey: 'userId',
  as: 'user',
});

const initModels = async (force = false, alter = false) => {
  await sequelize.sync({ force, alter });
  console.log('All models were synchronized successfully.');
};

module.exports = {
  sequelize,
  initModels,
  User,
  Team,
  TeamMember,
  TeamInvitation,
  Form,
  FormVersion,
  FormField,
  Submission,
  UploadedFile,
  RefreshToken,
  ApprovalFlow,
  ApprovalNode,
  ApprovalLog,
  WebhookLog,
  ScheduledExport,
  ScheduledExportLog,
  ApiToken,
  Notification,
  EmailLog,
  ImportRecord,
};
