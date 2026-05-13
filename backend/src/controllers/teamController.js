const teamService = require('../services/teamService');
const { successResponse, errorResponse } = require('../middleware');

const createTeam = async (req, res, next) => {
  try {
    const { name, description } = req.body;

    if (!name) {
      return errorResponse(res, 'Team name is required', 400);
    }

    const team = await teamService.createTeam(req.user.id, { name, description });

    return successResponse(res, team);
  } catch (err) {
    next(err);
  }
};

const getUserTeams = async (req, res, next) => {
  try {
    const teams = await teamService.getUserTeams(req.user.id);

    return successResponse(res, teams);
  } catch (err) {
    next(err);
  }
};

const getTeamById = async (req, res, next) => {
  try {
    const { teamId } = req.params;

    const team = await teamService.getTeamById(req.user.id, teamId);

    return successResponse(res, team);
  } catch (err) {
    next(err);
  }
};

const updateTeam = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const { name, description } = req.body;

    const team = await teamService.updateTeam(req.user.id, teamId, { name, description });

    return successResponse(res, team);
  } catch (err) {
    next(err);
  }
};

const deleteTeam = async (req, res, next) => {
  try {
    const { teamId } = req.params;

    await teamService.deleteTeam(req.user.id, teamId);

    return successResponse(res, { message: 'Team deleted successfully' });
  } catch (err) {
    next(err);
  }
};

const getTeamMembers = async (req, res, next) => {
  try {
    const { teamId } = req.params;

    const members = await teamService.getTeamMembers(req.user.id, teamId);

    return successResponse(res, members);
  } catch (err) {
    next(err);
  }
};

const updateTeamMemberRole = async (req, res, next) => {
  try {
    const { teamId, memberId } = req.params;
    const { role } = req.body;

    if (!['admin', 'editor', 'viewer'].includes(role)) {
      return errorResponse(res, 'Invalid role', 400);
    }

    const member = await teamService.updateTeamMemberRole(
      req.user.id,
      teamId,
      memberId,
      role
    );

    return successResponse(res, member);
  } catch (err) {
    next(err);
  }
};

const removeTeamMember = async (req, res, next) => {
  try {
    const { teamId, memberId } = req.params;

    await teamService.removeTeamMember(req.user.id, teamId, memberId);

    return successResponse(res, { message: 'Member removed from team' });
  } catch (err) {
    next(err);
  }
};

const createInvitation = async (req, res, next) => {
  try {
    const { teamId } = req.params;

    const invitation = await teamService.createInvitation(req.user.id, teamId);

    return successResponse(res, invitation);
  } catch (err) {
    next(err);
  }
};

const getInvitation = async (req, res, next) => {
  try {
    const { token } = req.params;

    const invitation = await teamService.getInvitation(token);

    return successResponse(res, invitation);
  } catch (err) {
    next(err);
  }
};

const acceptInvitation = async (req, res, next) => {
  try {
    const { token } = req.params;

    const team = await teamService.acceptInvitation(req.user.id, token);

    return successResponse(res, team);
  } catch (err) {
    next(err);
  }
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
