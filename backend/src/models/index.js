const sequelize = require('../config/database');

const User = require('./User');
const Team = require('./Team');
const TeamMember = require('./TeamMember');
const TeamInvitation = require('./TeamInvitation');
const Board = require('./Board');
const BoardColumn = require('./BoardColumn');
const Tag = require('./Tag');
const Card = require('./Card');
const CardTag = require('./CardTag');
const Comment = require('./Comment');
const Attachment = require('./Attachment');
const CardActivity = require('./CardActivity');
const UserFilter = require('./UserFilter');
const RefreshToken = require('./RefreshToken');
const AutomationRule = require('./AutomationRule');
const RuleExecutionLog = require('./RuleExecutionLog');
const AuditLog = require('./AuditLog');
const SearchHistory = require('./SearchHistory');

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
  Board,
  BoardColumn,
  Tag,
  Card,
  CardTag,
  Comment,
  Attachment,
  CardActivity,
  UserFilter,
  RefreshToken,
  AutomationRule,
  RuleExecutionLog,
  AuditLog,
  SearchHistory,
};
