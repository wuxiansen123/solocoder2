const teamService = require('../services/teamService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getUserTeams = async (req, res, next) => {
  try {
    const teams = await teamService.getUserTeams(req.user.id);
    successResponse(res, { teams });
  } catch (error) {
    logger.error('Get user teams error:', error);
    next(error);
  }
};

const getTeamById = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const team = await teamService.getTeamById(teamId, req.user.id);
    successResponse(res, { team });
  } catch (error) {
    logger.error('Get team error:', error);
    next(error);
  }
};

const createTeam = async (req, res, next) => {
  try {
    const { name, description } = req.body;
    const team = await teamService.createTeam(req.user.id, name, description);
    successResponse(res, { team });
  } catch (error) {
    logger.error('Create team error:', error);
    next(error);
  }
};

const updateTeam = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const team = await teamService.updateTeam(teamId, req.user.id, req.body);
    successResponse(res, { team });
  } catch (error) {
    logger.error('Update team error:', error);
    next(error);
  }
};

const deleteTeam = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const result = await teamService.deleteTeam(teamId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete team error:', error);
    next(error);
  }
};

const getTeamMembers = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const members = await teamService.getTeamMembers(teamId, req.user.id);
    successResponse(res, { members });
  } catch (error) {
    logger.error('Get team members error:', error);
    next(error);
  }
};

const updateMemberRole = async (req, res, next) => {
  try {
    const { teamId, memberId } = req.params;
    const { role } = req.body;
    const result = await teamService.updateMemberRole(teamId, memberId, role, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Update member role error:', error);
    next(error);
  }
};

const removeTeamMember = async (req, res, next) => {
  try {
    const { teamId, memberId } = req.params;
    const result = await teamService.removeTeamMember(teamId, memberId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Remove team member error:', error);
    next(error);
  }
};

const createInvitation = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const invitation = await teamService.createInvitation(teamId, req.user.id);
    successResponse(res, { invitation });
  } catch (error) {
    logger.error('Create invitation error:', error);
    next(error);
  }
};

const acceptInvitation = async (req, res, next) => {
  try {
    const { token } = req.params;
    const result = await teamService.acceptInvitation(token, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Accept invitation error:', error);
    next(error);
  }
};

const getTeamInvitations = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const invitations = await teamService.getTeamInvitations(teamId, req.user.id);
    successResponse(res, { invitations });
  } catch (error) {
    logger.error('Get team invitations error:', error);
    next(error);
  }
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
};
