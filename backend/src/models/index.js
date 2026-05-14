const User = require('./User');
const RefreshToken = require('./RefreshToken');
const DataSource = require('./DataSource');
const QueryTemplate = require('./QueryTemplate');
const Dashboard = require('./Dashboard');
const Chart = require('./Chart');
const DashboardPermission = require('./DashboardPermission');
const DashboardShare = require('./DashboardShare');
const AuditLog = require('./AuditLog');

const AlertRule = require('./AlertRule');
const AlertEvent = require('./AlertEvent');
const NotificationChannel = require('./NotificationChannel');
const ChartAnnotation = require('./ChartAnnotation');
const ReportSubscription = require('./ReportSubscription');
const ReportHistory = require('./ReportHistory');
const DashboardTemplate = require('./DashboardTemplate');
const DashboardTemplateLink = require('./DashboardTemplateLink');
const AdhocQueryHistory = require('./AdhocQueryHistory');

User.hasMany(RefreshToken, { foreignKey: 'userId', as: 'refreshTokens' });
RefreshToken.belongsTo(User, { foreignKey: 'userId', as: 'user' });

User.hasMany(DataSource, { foreignKey: 'createdBy', as: 'dataSources' });
DataSource.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

DataSource.hasMany(QueryTemplate, { foreignKey: 'dataSourceId', as: 'queryTemplates' });
QueryTemplate.belongsTo(DataSource, { foreignKey: 'dataSourceId', as: 'dataSource' });

User.hasMany(Dashboard, { foreignKey: 'createdBy', as: 'dashboards' });
Dashboard.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

Dashboard.hasMany(Chart, { foreignKey: 'dashboardId', as: 'charts' });
Chart.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });

Chart.belongsTo(DataSource, { foreignKey: 'dataSourceId', as: 'dataSource' });
Chart.belongsTo(QueryTemplate, { foreignKey: 'queryTemplateId', as: 'queryTemplate' });

Dashboard.hasMany(DashboardPermission, { foreignKey: 'dashboardId', as: 'permissions' });
DashboardPermission.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });
DashboardPermission.belongsTo(User, { foreignKey: 'userId', as: 'user' });

Dashboard.hasMany(DashboardShare, { foreignKey: 'dashboardId', as: 'shares' });
DashboardShare.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });
DashboardShare.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });

AlertRule.belongsTo(DataSource, { foreignKey: 'dataSourceId', as: 'dataSource' });
AlertRule.belongsTo(Chart, { foreignKey: 'chartId', as: 'chart' });
AlertRule.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });
AlertRule.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
DataSource.hasMany(AlertRule, { foreignKey: 'dataSourceId', as: 'alertRules' });
Dashboard.hasMany(AlertRule, { foreignKey: 'dashboardId', as: 'alertRules' });

AlertEvent.belongsTo(AlertRule, { foreignKey: 'alertRuleId', as: 'alertRule' });
AlertRule.hasMany(AlertEvent, { foreignKey: 'alertRuleId', as: 'events' });

NotificationChannel.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
User.hasMany(NotificationChannel, { foreignKey: 'createdBy', as: 'notificationChannels' });

ChartAnnotation.belongsTo(Chart, { foreignKey: 'chartId', as: 'chart' });
ChartAnnotation.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
Chart.hasMany(ChartAnnotation, { foreignKey: 'chartId', as: 'annotations' });

ReportSubscription.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });
ReportSubscription.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
Dashboard.hasMany(ReportSubscription, { foreignKey: 'dashboardId', as: 'reportSubscriptions' });

ReportHistory.belongsTo(ReportSubscription, { foreignKey: 'subscriptionId', as: 'subscription' });
ReportHistory.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });
ReportHistory.belongsTo(User, { foreignKey: 'generatedBy', as: 'generator' });
ReportSubscription.hasMany(ReportHistory, { foreignKey: 'subscriptionId', as: 'history' });

DashboardTemplate.belongsTo(User, { foreignKey: 'createdBy', as: 'creator' });
User.hasMany(DashboardTemplate, { foreignKey: 'createdBy', as: 'templates' });

DashboardTemplateLink.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });
DashboardTemplateLink.belongsTo(DashboardTemplate, { foreignKey: 'templateId', as: 'template' });

AdhocQueryHistory.belongsTo(User, { foreignKey: 'userId', as: 'user' });
AdhocQueryHistory.belongsTo(DataSource, { foreignKey: 'dataSourceId', as: 'dataSource' });
AdhocQueryHistory.belongsTo(Dashboard, { foreignKey: 'dashboardId', as: 'dashboard' });

module.exports = {
  User,
  RefreshToken,
  DataSource,
  QueryTemplate,
  Dashboard,
  Chart,
  DashboardPermission,
  DashboardShare,
  AuditLog,
  AlertRule,
  AlertEvent,
  NotificationChannel,
  ChartAnnotation,
  ReportSubscription,
  ReportHistory,
  DashboardTemplate,
  DashboardTemplateLink,
  AdhocQueryHistory,
};
