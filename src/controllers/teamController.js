const Joi = require('joi');
const teamService = require('../services/teamService');
const { catchAsync } = require('../middleware/errorHandler');

const createTeamSchema = Joi.object({
  name: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow(''),
  department_id: Joi.string().uuid(),
  settings: Joi.object()
});

const updateTeamSchema = Joi.object({
  name: Joi.string().min(1).max(200),
  description: Joi.string().allow(''),
  department_id: Joi.string().uuid(),
  is_active: Joi.boolean(),
  settings: Joi.object()
});

const addMemberSchema = Joi.object({
  user_id: Joi.string().uuid().required(),
  role: Joi.string().valid('leader', 'member')
});

const updateMemberRoleSchema = Joi.object({
  role: Joi.string().valid('leader', 'member').required()
});

const teamController = {
  createTeam: catchAsync(async (req, res) => {
    const validated = await createTeamSchema.validateAsync(req.body, { abortEarly: false });
    const team = await teamService.createTeam(validated, req.user.organizationId);
    
    res.status(201).json({
      success: true,
      message: '团队创建成功',
      data: team
    });
  }),

  getTeams: catchAsync(async (req, res) => {
    const { page = 1, limit = 50, departmentId, search, includeMembers = false } = req.query;
    
    const result = await teamService.getTeams(req.user.organizationId, {
      page: parseInt(page),
      limit: parseInt(limit),
      departmentId,
      search,
      includeMembers: includeMembers === 'true'
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  getTeamById: catchAsync(async (req, res) => {
    const team = await teamService.getTeamById(req.params.id, req.user.organizationId, true);
    
    res.status(200).json({
      success: true,
      data: team
    });
  }),

  updateTeam: catchAsync(async (req, res) => {
    const validated = await updateTeamSchema.validateAsync(req.body, { abortEarly: false });
    const team = await teamService.updateTeam(req.params.id, req.user.organizationId, validated);
    
    res.status(200).json({
      success: true,
      message: '团队更新成功',
      data: team
    });
  }),

  deleteTeam: catchAsync(async (req, res) => {
    const result = await teamService.deleteTeam(req.params.id, req.user.organizationId);
    
    res.status(200).json({
      success: true,
      message: '团队已删除',
      data: result
    });
  }),

  addTeamMember: catchAsync(async (req, res) => {
    const validated = await addMemberSchema.validateAsync(req.body, { abortEarly: false });
    const member = await teamService.addTeamMember(
      req.params.id, 
      req.user.organizationId, 
      validated.user_id,
      validated.role
    );
    
    res.status(201).json({
      success: true,
      message: '添加成员成功',
      data: member
    });
  }),

  removeTeamMember: catchAsync(async (req, res) => {
    const result = await teamService.removeTeamMember(req.params.id, req.user.organizationId, req.params.userId);
    
    res.status(200).json({
      success: true,
      message: '移除成员成功',
      data: result
    });
  }),

  updateMemberRole: catchAsync(async (req, res) => {
    const validated = await updateMemberRoleSchema.validateAsync(req.body, { abortEarly: false });
    const member = await teamService.updateMemberRole(
      req.params.id, 
      req.user.organizationId, 
      req.params.userId,
      validated.role
    );
    
    res.status(200).json({
      success: true,
      message: '成员角色更新成功',
      data: member
    });
  }),

  getTeamMembers: catchAsync(async (req, res) => {
    const { page = 1, limit = 50, role } = req.query;
    
    const result = await teamService.getTeamMembers(req.params.id, req.user.organizationId, {
      page: parseInt(page),
      limit: parseInt(limit),
      role
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  })
};

module.exports = teamController;
