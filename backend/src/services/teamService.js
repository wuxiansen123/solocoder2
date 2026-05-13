const { Team, TeamMember, TeamInvitation, User } = require('../models');
const { AppError } = require('../middleware');
const { v4: uuidv4 } = require('uuid');

const createTeam = async (userId, { name, description }) => {
  const team = await Team.create({
    name,
    description,
    ownerId: userId,
  });

  await TeamMember.create({
    teamId: team.id,
    userId,
    role: 'admin',
  });

  return team;
};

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
  }));
};

const getTeamById = async (userId, teamId) => {
  const teamMember = await TeamMember.findOne({
    where: { userId, teamId },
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

const updateTeam = async (userId, teamId, { name, description }) => {
  const teamMember = await TeamMember.findOne({
    where: { userId, teamId, role: 'admin' },
  });

  if (!teamMember) {
    throw new AppError('Access denied - Admin role required', 403);
  }

  const team = await Team.findByPk(teamId);
  if (!team) {
    throw new AppError('Team not found', 404);
  }

  await team.update({ name, description });
  return team;
};

const deleteTeam = async (userId, teamId) => {
  const teamMember = await TeamMember.findOne({
    where: { userId, teamId, role: 'admin' },
  });

  if (!teamMember) {
    throw new AppError('Access denied - Admin role required', 403);
  }

  const team = await Team.findByPk(teamId);
  if (!team) {
    throw new AppError('Team not found', 404);
  }

  await team.destroy();
  return true;
};

const getTeamMembers = async (userId, teamId) => {
  const membership = await TeamMember.findOne({
    where: { userId, teamId },
  });

  if (!membership) {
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
  });

  return members.map((m) => ({
    ...m.user.toJSON(),
    role: m.role,
    joinedAt: m.joinedAt,
  }));
};

const updateTeamMemberRole = async (userId, teamId, memberId, newRole) => {
  const adminMember = await TeamMember.findOne({
    where: { userId, teamId, role: 'admin' },
  });

  if (!adminMember) {
    throw new AppError('Access denied - Admin role required', 403);
  }

  const member = await TeamMember.findOne({
    where: { teamId, userId: memberId },
  });

  if (!member) {
    throw new AppError('Member not found', 404);
  }

  await member.update({ role: newRole });
  return member;
};

const removeTeamMember = async (userId, teamId, memberId) => {
  const adminMember = await TeamMember.findOne({
    where: { userId, teamId, role: 'admin' },
  });

  if (!adminMember) {
    throw new AppError('Access denied - Admin role required', 403);
  }

  const member = await TeamMember.findOne({
    where: { teamId, userId: memberId },
  });

  if (!member) {
    throw new AppError('Member not found', 404);
  }

  if (member.userId === userId) {
    throw new AppError('Cannot remove yourself from the team', 400);
  }

  await member.destroy();
  return true;
};

const createInvitation = async (userId, teamId) => {
  const adminMember = await TeamMember.findOne({
    where: { userId, teamId, role: 'admin' },
  });

  if (!adminMember) {
    throw new AppError('Access denied - Admin role required', 403);
  }

  const expiresAt = new Date();
  expiresAt.setHours(expiresAt.getHours() + 72);

  const invitation = await TeamInvitation.create({
    teamId,
    invitedBy: userId,
    token: uuidv4(),
    expiresAt,
  });

  return invitation;
};

const getInvitation = async (token) => {
  const invitation = await TeamInvitation.findOne({
    where: { token },
    include: [
      {
        model: Team,
        as: 'team',
      },
    ],
  });

  if (!invitation) {
    throw new AppError('Invalid invitation token', 404);
  }

  if (invitation.isUsed) {
    throw new AppError('Invitation already used', 400);
  }

  if (new Date() > invitation.expiresAt) {
    throw new AppError('Invitation expired', 400);
  }

  return invitation;
};

const acceptInvitation = async (userId, token) => {
  const invitation = await getInvitation(token);

  const existingMember = await TeamMember.findOne({
    where: { userId, teamId: invitation.teamId },
  });

  if (existingMember) {
    throw new AppError('Already a member of this team', 400);
  }

  await TeamMember.create({
    teamId: invitation.teamId,
    userId,
    role: 'viewer',
  });

  await invitation.update({
    isUsed: true,
    usedBy: userId,
    usedAt: new Date(),
  });

  return Team.findByPk(invitation.teamId);
};

module.exports = {
  createTeam,
  getUserTeams,
  getTeamById,
  updateTeam,
  deleteTeam,
  getTeamMembers,
  updateTeamMemberRole,
  removeTeamMember,
  createInvitation,
  getInvitation,
  acceptInvitation,
};
