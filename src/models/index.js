const Organization = require('./Organization');
const Department = require('./Department');
const Team = require('./Team');
const TeamMember = require('./TeamMember');
const User = require('./User');
const Permission = require('./Permission');
const RolePermission = require('./RolePermission');
const Project = require('./Project');
const ProjectMember = require('./ProjectMember');
const Task = require('./Task');
const TaskDependency = require('./TaskDependency');
const TaskStatusHistory = require('./TaskStatusHistory');
const TaskComment = require('./TaskComment');
const Milestone = require('./Milestone');
const Notification = require('./Notification');
const NotificationTemplate = require('./NotificationTemplate');
const ProjectActivity = require('./ProjectActivity');
const File = require('./File');
const AuditLog = require('./AuditLog');
const SystemSetting = require('./SystemSetting');

const WorkflowConfig = require('./WorkflowConfig');
const WorkflowState = require('./WorkflowState');
const WorkflowTransition = require('./WorkflowTransition');
const WorkflowPermission = require('./WorkflowPermission');
const WorkflowCondition = require('./WorkflowCondition');
const WorkflowAction = require('./WorkflowAction');
const WorkflowVersion = require('./WorkflowVersion');
const WorkflowInstance = require('./WorkflowInstance');
const WorkflowInstanceHistory = require('./WorkflowInstanceHistory');
const TaskPermission = require('./TaskPermission');
const FieldPermission = require('./FieldPermission');
const CriticalPathCache = require('./CriticalPathCache');
const DependencyNotification = require('./DependencyNotification');
const ReportJob = require('./ReportJob');
const ProjectHealthSnapshot = require('./ProjectHealthSnapshot');

Organization.hasMany(Department, {
  foreignKey: 'organization_id',
  as: 'departments'
});
Department.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

Organization.hasMany(Team, {
  foreignKey: 'organization_id',
  as: 'teams'
});
Team.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

Department.hasMany(Team, {
  foreignKey: 'department_id',
  as: 'teams'
});
Team.belongsTo(Department, {
  foreignKey: 'department_id',
  as: 'department'
});

Team.hasMany(TeamMember, {
  foreignKey: 'team_id',
  as: 'members'
});
TeamMember.belongsTo(Team, {
  foreignKey: 'team_id',
  as: 'team'
});

User.hasMany(TeamMember, {
  foreignKey: 'user_id',
  as: 'team_memberships'
});
TeamMember.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Organization.hasMany(User, {
  foreignKey: 'organization_id',
  as: 'users'
});
User.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

Department.hasMany(User, {
  foreignKey: 'department_id',
  as: 'users'
});
User.belongsTo(Department, {
  foreignKey: 'department_id',
  as: 'department'
});

Permission.hasMany(RolePermission, {
  foreignKey: 'permission_id',
  as: 'role_permissions'
});
RolePermission.belongsTo(Permission, {
  foreignKey: 'permission_id',
  as: 'permission'
});

Organization.hasMany(Project, {
  foreignKey: 'organization_id',
  as: 'projects'
});
Project.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

Team.hasMany(Project, {
  foreignKey: 'team_id',
  as: 'projects'
});
Project.belongsTo(Team, {
  foreignKey: 'team_id',
  as: 'team'
});

User.hasMany(Project, {
  foreignKey: 'creator_id',
  as: 'created_projects'
});
Project.belongsTo(User, {
  foreignKey: 'creator_id',
  as: 'creator'
});

Project.hasMany(ProjectMember, {
  foreignKey: 'project_id',
  as: 'members'
});
ProjectMember.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

User.hasMany(ProjectMember, {
  foreignKey: 'user_id',
  as: 'project_memberships'
});
ProjectMember.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Project.hasMany(Task, {
  foreignKey: 'project_id',
  as: 'tasks'
});
Task.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

Task.hasMany(Task, {
  foreignKey: 'parent_id',
  as: 'subtasks'
});
Task.belongsTo(Task, {
  foreignKey: 'parent_id',
  as: 'parent'
});

User.hasMany(Task, {
  foreignKey: 'creator_id',
  as: 'created_tasks'
});
Task.belongsTo(User, {
  foreignKey: 'creator_id',
  as: 'creator'
});

User.hasMany(Task, {
  foreignKey: 'assignee_id',
  as: 'assigned_tasks'
});
Task.belongsTo(User, {
  foreignKey: 'assignee_id',
  as: 'assignee'
});

Task.hasMany(TaskDependency, {
  foreignKey: 'task_id',
  as: 'dependencies'
});
TaskDependency.belongsTo(Task, {
  foreignKey: 'task_id',
  as: 'task'
});

TaskDependency.belongsTo(Task, {
  foreignKey: 'depends_on_task_id',
  as: 'depends_on'
});

Task.hasMany(TaskStatusHistory, {
  foreignKey: 'task_id',
  as: 'status_history'
});
TaskStatusHistory.belongsTo(Task, {
  foreignKey: 'task_id',
  as: 'task'
});

User.hasMany(TaskStatusHistory, {
  foreignKey: 'user_id',
  as: 'task_status_changes'
});
TaskStatusHistory.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Task.hasMany(TaskComment, {
  foreignKey: 'task_id',
  as: 'comments'
});
TaskComment.belongsTo(Task, {
  foreignKey: 'task_id',
  as: 'task'
});

User.hasMany(TaskComment, {
  foreignKey: 'user_id',
  as: 'task_comments'
});
TaskComment.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

TaskComment.hasMany(TaskComment, {
  foreignKey: 'parent_id',
  as: 'replies'
});
TaskComment.belongsTo(TaskComment, {
  foreignKey: 'parent_id',
  as: 'parent_comment'
});

Project.hasMany(Milestone, {
  foreignKey: 'project_id',
  as: 'milestones'
});
Milestone.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

User.hasMany(Milestone, {
  foreignKey: 'creator_id',
  as: 'created_milestones'
});
Milestone.belongsTo(User, {
  foreignKey: 'creator_id',
  as: 'creator'
});

User.hasMany(Notification, {
  foreignKey: 'user_id',
  as: 'notifications'
});
Notification.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Project.hasMany(ProjectActivity, {
  foreignKey: 'project_id',
  as: 'activities'
});
ProjectActivity.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

User.hasMany(ProjectActivity, {
  foreignKey: 'user_id',
  as: 'activities'
});
ProjectActivity.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Organization.hasMany(File, {
  foreignKey: 'organization_id',
  as: 'files'
});
File.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

User.hasMany(File, {
  foreignKey: 'uploaded_by',
  as: 'uploaded_files'
});
File.belongsTo(User, {
  foreignKey: 'uploaded_by',
  as: 'uploader'
});

Project.hasMany(File, {
  foreignKey: 'project_id',
  as: 'files'
});
File.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

Task.hasMany(File, {
  foreignKey: 'task_id',
  as: 'attachments'
});
File.belongsTo(Task, {
  foreignKey: 'task_id',
  as: 'task'
});

Organization.hasMany(AuditLog, {
  foreignKey: 'organization_id',
  as: 'audit_logs'
});
AuditLog.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

User.hasMany(AuditLog, {
  foreignKey: 'user_id',
  as: 'audit_logs'
});
AuditLog.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Organization.hasMany(SystemSetting, {
  foreignKey: 'organization_id',
  as: 'settings'
});
SystemSetting.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

Organization.hasMany(WorkflowConfig, {
  foreignKey: 'organization_id',
  as: 'workflows'
});
WorkflowConfig.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

WorkflowConfig.hasMany(WorkflowState, {
  foreignKey: 'workflow_config_id',
  as: 'states'
});
WorkflowState.belongsTo(WorkflowConfig, {
  foreignKey: 'workflow_config_id',
  as: 'workflow'
});

WorkflowConfig.hasMany(WorkflowTransition, {
  foreignKey: 'workflow_config_id',
  as: 'transitions'
});
WorkflowTransition.belongsTo(WorkflowConfig, {
  foreignKey: 'workflow_config_id',
  as: 'workflow'
});

WorkflowTransition.belongsTo(WorkflowState, {
  foreignKey: 'from_state_id',
  as: 'from_state'
});
WorkflowTransition.belongsTo(WorkflowState, {
  foreignKey: 'to_state_id',
  as: 'to_state'
});

WorkflowTransition.hasMany(WorkflowPermission, {
  foreignKey: 'transition_id',
  as: 'permissions'
});
WorkflowPermission.belongsTo(WorkflowTransition, {
  foreignKey: 'transition_id',
  as: 'transition'
});

WorkflowTransition.hasMany(WorkflowCondition, {
  foreignKey: 'transition_id',
  as: 'conditions'
});
WorkflowCondition.belongsTo(WorkflowTransition, {
  foreignKey: 'transition_id',
  as: 'transition'
});

WorkflowTransition.hasMany(WorkflowAction, {
  foreignKey: 'transition_id',
  as: 'actions'
});
WorkflowAction.belongsTo(WorkflowTransition, {
  foreignKey: 'transition_id',
  as: 'transition'
});

WorkflowConfig.hasMany(WorkflowVersion, {
  foreignKey: 'workflow_config_id',
  as: 'versions'
});
WorkflowVersion.belongsTo(WorkflowConfig, {
  foreignKey: 'workflow_config_id',
  as: 'workflow'
});

Task.hasOne(WorkflowInstance, {
  foreignKey: 'task_id',
  as: 'workflow_instance'
});
WorkflowInstance.belongsTo(Task, {
  foreignKey: 'task_id',
  as: 'task'
});

WorkflowInstance.belongsTo(WorkflowConfig, {
  foreignKey: 'workflow_config_id',
  as: 'workflow'
});
WorkflowInstance.belongsTo(WorkflowVersion, {
  foreignKey: 'workflow_version_id',
  as: 'version'
});
WorkflowInstance.belongsTo(WorkflowState, {
  foreignKey: 'current_state_id',
  as: 'current_state'
});

WorkflowInstance.hasMany(WorkflowInstanceHistory, {
  foreignKey: 'workflow_instance_id',
  as: 'history'
});
WorkflowInstanceHistory.belongsTo(WorkflowInstance, {
  foreignKey: 'workflow_instance_id',
  as: 'instance'
});
WorkflowInstanceHistory.belongsTo(WorkflowState, {
  foreignKey: 'from_state_id',
  as: 'from_state'
});
WorkflowInstanceHistory.belongsTo(WorkflowState, {
  foreignKey: 'to_state_id',
  as: 'to_state'
});
WorkflowInstanceHistory.belongsTo(WorkflowTransition, {
  foreignKey: 'transition_id',
  as: 'transition'
});

Task.hasMany(TaskPermission, {
  foreignKey: 'task_id',
  as: 'task_permissions'
});
TaskPermission.belongsTo(Task, {
  foreignKey: 'task_id',
  as: 'task'
});
TaskPermission.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Organization.hasMany(FieldPermission, {
  foreignKey: 'organization_id',
  as: 'field_permissions'
});
FieldPermission.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});

Project.hasMany(CriticalPathCache, {
  foreignKey: 'project_id',
  as: 'critical_path_caches'
});
CriticalPathCache.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

DependencyNotification.belongsTo(Task, {
  foreignKey: 'triggering_task_id',
  as: 'triggering_task'
});
DependencyNotification.belongsTo(Task, {
  foreignKey: 'affected_task_id',
  as: 'affected_task'
});

Organization.hasMany(ReportJob, {
  foreignKey: 'organization_id',
  as: 'report_jobs'
});
ReportJob.belongsTo(Organization, {
  foreignKey: 'organization_id',
  as: 'organization'
});
ReportJob.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Project.hasMany(ProjectHealthSnapshot, {
  foreignKey: 'project_id',
  as: 'health_snapshots'
});
ProjectHealthSnapshot.belongsTo(Project, {
  foreignKey: 'project_id',
  as: 'project'
});

module.exports = {
  Organization,
  Department,
  Team,
  TeamMember,
  User,
  Permission,
  RolePermission,
  Project,
  ProjectMember,
  Task,
  TaskDependency,
  TaskStatusHistory,
  TaskComment,
  Milestone,
  Notification,
  NotificationTemplate,
  ProjectActivity,
  File,
  AuditLog,
  SystemSetting,
  WorkflowConfig,
  WorkflowState,
  WorkflowTransition,
  WorkflowPermission,
  WorkflowCondition,
  WorkflowAction,
  WorkflowVersion,
  WorkflowInstance,
  WorkflowInstanceHistory,
  TaskPermission,
  FieldPermission,
  CriticalPathCache,
  DependencyNotification,
  ReportJob,
  ProjectHealthSnapshot
};
