const { v4: uuidv4 } = require('uuid');
const { Team, TeamMember, TeamInvitation, User } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getUserTeams = async (userId) => {
  const teamMembers = await TeamMember.findAll({
    where: { userId },
    include: [
      {
        model: Team,
        as: 'team',
        include: [
          {
            model: User,
            as: 'owner',
            attributes: ['id', 'name', 'email', 'avatarUrl'],
          },
        ],
      },
    ],
  });

  return teamMembers.map((tm) => ({
    ...tm.team.toJSON(),
    role: tm.role,
    joinedAt: tm.joinedAt,
  }));
};

const getTeamById = async (teamId, userId) => {
  const teamMember = await TeamMember.findOne({
    where: { teamId, userId },
    include: [
      {
        model: Team,
        as: 'team',
        include: [
          {
            model: User,
            as: 'owner',
            attributes: ['id', 'name', 'email', 'avatarUrl'],
          },
        ],
      },
    ],
  });

  if (!teamMember) {
    throw new AppError('Team not found or access denied', 404);
  }

  return {
    ...teamMember.team.toJSON(),
    role: teamMember.role,
  };
};

const createTeam = async (userId, name, description) => {
  if (!name) {
    throw new AppError('Team name is required', 400);
  }

  const team = await Team.create({
    name,
    description,
    ownerId: userId,
  });

  await TeamMember.create({
    teamId: team.id,
    userId,
    role: 'admin',
    joinedAt: new Date(),
  });

  return team.toJSON();
};

const updateTeam = async (teamId, userId, updates) => {
  const teamMember = await TeamMember.findOne({
    where: { teamId, userId, role: 'admin' },
    include: [{ model: Team, as: 'team' }],
  });

  if (!teamMember) {
    throw new AppError('Team not found or insufficient permissions', 404);
  }

  const team = teamMember.team;
  const allowedUpdates = ['name', 'description', 'settings'];
  const validUpdates = {};

  for (const key of allowedUpdates) {
    if (updates[key] !== undefined) {
      validUpdates[key] = updates[key];
    }
  }

  await team.update(validUpdates);

  return team.toJSON();
};

const deleteTeam = async (teamId, userId) => {
  const teamMember = await TeamMember.findOne({
    where: { teamId, userId, role: 'admin' },
    include: [{ model: Team, as: 'team' }],
  });

  if (!teamMember) {
    throw new AppError('Team not found or insufficient permissions', 404);
  }

  await teamMember.team.destroy();

  return { message: 'Team deleted successfully' };
};

const getTeamMembers = async (teamId, userId) => {
  const isMember = await TeamMember.findOne({
    where: { teamId, userId },
  });

  if (!isMember) {
    throw new AppError('Team not found or access denied', 404);
  }

  const members = await TeamMember.findAll({
    where: { teamId },
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
    ],
    order: [['created_at', 'ASC']],
  });

  return members.map((tm) => ({
    id: tm.user.id,
    name: tm.user.name,
    email: tm.user.email,
    avatarUrl: tm.user.avatarUrl,
    role: tm.role,
    joinedAt: tm.joinedAt,
  }));
};

const updateMemberRole = async (teamId, memberId, newRole, userId) => {
  const adminMember = await TeamMember.findOne({
    where: { teamId, userId, role: 'admin' },
  });

  if (!adminMember) {
    throw new AppError('Insufficient permissions', 403);
  }

  const targetMember = await TeamMember.findOne({
    where: { teamId, userId: memberId },
  });

  if (!targetMember) {
    throw new AppError('Member not found', 404);
  }

  if (!['admin', 'editor', 'viewer'].includes(newRole)) {
    throw new AppError('Invalid role', 400);
  }

  await targetMember.update({ role: newRole });

  return {
    memberId,
    role: newRole,
  };
};

const removeTeamMember = async (teamId, memberId, userId) => {
  const adminMember = await TeamMember.findOne({
    where: { teamId, userId, role: 'admin' },
  });

  if (!adminMember) {
    throw new AppError('Insufficient permissions', 403);
  }

  const targetMember = await TeamMember.findOne({
    where: { teamId, userId: memberId },
  });

  if (!targetMember) {
    throw new AppError('Member not found', 404);
  }

  if (targetMember.role === 'admin') {
    throw new AppError('Cannot remove team owner/admin', 400);
  }

  await targetMember.destroy();

  return { message: 'Member removed successfully' };
};

const createInvitation = async (teamId, userId) => {
  const isAdmin = await TeamMember.findOne({
    where: { teamId, userId, role: 'admin' },
  });

  if (!isAdmin) {
    throw new AppError('Insufficient permissions', 403);
  }

  const token = uuidv4();
  const expiresAt = new Date(Date.now() + 72 * 60 * 60 * 1000);

  const invitation = await TeamInvitation.create({
    teamId,
    invitedBy: userId,
    token,
    expiresAt,
    isUsed: false,
  });

  return {
    token: invitation.token,
    expiresAt: invitation.expiresAt,
    expiresInHours: 72,
  };
};

const acceptInvitation = async (token, userId) => {
  const invitation = await TeamInvitation.findOne({
    where: { token, isUsed: false },
    include: [{ model: Team, as: 'team' }],
  });

  if (!invitation) {
    throw new AppError('Invalid invitation token', 400);
  }

  if (invitation.expiresAt < new Date()) {
    throw new AppError('Invitation has expired', 400);
  }

  const existingMember = await TeamMember.findOne({
    where: { teamId: invitation.teamId, userId },
  });

  if (existingMember) {
    throw new AppError('Already a member of this team', 400);
  }

  await TeamMember.create({
    teamId: invitation.teamId,
    userId,
    role: 'viewer',
    joinedAt: new Date(),
  });

  await invitation.update({
    isUsed: true,
    usedBy: userId,
    usedAt: new Date(),
  });

  return {
    team: invitation.team.toJSON(),
    role: 'viewer',
  };
};

const getTeamInvitations = async (teamId, userId) => {
  const isAdmin = await TeamMember.findOne({
    where: { teamId, userId, role: 'admin' },
  });

  if (!isAdmin) {
    throw new AppError('Insufficient permissions', 403);
  }

  const invitations = await TeamInvitation.findAll({
    where: { teamId },
    include: [
      {
        model: User,
        as: 'inviter',
        attributes: ['id', 'name', 'email'],
      },
    ],
    order: [['created_at', 'DESC']],
  });

  return invitations;
};

const checkTeamRole = async (teamId, userId) => {
  const teamMember = await TeamMember.findOne({
    where: { teamId, userId },
  });

  return teamMember?.role || null;
};

module.exports = {
  getUserTeams,
  getTeamById,
  createTeam,
  updateTeam,
  deleteTeam,
  getTeamMembers,
  updateMemberRole,
  removeTeamMember,
  createInvitation,
  acceptInvitation,
  getTeamInvitations,
  checkTeamRole,
};
