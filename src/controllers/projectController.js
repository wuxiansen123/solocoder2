const Joi = require('joi');
const projectService = require('../services/projectService');
const progressService = require('../services/progressService');
const notificationService = require('../services/notificationService');
const { catchAsync } = require('../middleware/errorHandler');

const createProjectSchema = Joi.object({
  name: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow(''),
  team_id: Joi.string().uuid(),
  start_date: Joi.date().iso(),
  end_date: Joi.date().iso().min(Joi.ref('start_date')),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical'),
  tags: Joi.array().items(Joi.string()),
  budget: Joi.number().positive()
});

const updateProjectSchema = Joi.object({
  name: Joi.string().min(1).max(200),
  description: Joi.string().allow(''),
  status: Joi.string().valid('planning', 'in_progress', 'paused', 'completed', 'archived'),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical'),
  start_date: Joi.date().iso(),
  end_date: Joi.date().iso(),
  budget: Joi.number(),
  tags: Joi.array().items(Joi.string()),
  settings: Joi.object(),
  team_id: Joi.string().uuid()
});

const addMemberSchema = Joi.object({
  user_id: Joi.string().uuid().required(),
  role: Joi.string().valid('owner', 'manager', 'member')
});

const updateMemberRoleSchema = Joi.object({
  role: Joi.string().valid('owner', 'manager', 'member').required()
});

const projectController = {
  createProject: catchAsync(async (req, res) => {
    const validated = await createProjectSchema.validateAsync(req.body, { abortEarly: false });
    const project = await projectService.createProject(validated, req.user.id, req.user.organizationId);
    
    res.status(201).json({
      success: true,
      message: '项目创建成功',
      data: project
    });
  }),

  getProjects: catchAsync(async (req, res) => {
    const { page = 1, limit = 20, status, teamId, search, sortBy = 'created_at', sortOrder = 'DESC' } = req.query;
    
    const result = await projectService.getProjects(req.user.id, req.user.organizationId, {
      page: parseInt(page),
      limit: parseInt(limit),
      status,
      teamId,
      search,
      sortBy,
      sortOrder
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  getProjectById: catchAsync(async (req, res) => {
    const project = await projectService.getProjectById(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: project
    });
  }),

  updateProject: catchAsync(async (req, res) => {
    const validated = await updateProjectSchema.validateAsync(req.body, { abortEarly: false });
    const project = await projectService.updateProject(req.params.id, req.user.id, validated);
    
    res.status(200).json({
      success: true,
      message: '项目更新成功',
      data: project
    });
  }),

  deleteProject: catchAsync(async (req, res) => {
    const result = await projectService.deleteProject(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      message: '项目已删除',
      data: result
    });
  }),

  getProjectStats: catchAsync(async (req, res) => {
    const stats = await projectService.getProjectStats(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: stats
    });
  }),

  addProjectMember: catchAsync(async (req, res) => {
    const validated = await addMemberSchema.validateAsync(req.body, { abortEarly: false });
    const member = await projectService.addProjectMember(
      req.params.id, 
      req.user.id, 
      validated.user_id,
      validated.role
    );
    
    res.status(201).json({
      success: true,
      message: '添加成员成功',
      data: member
    });
  }),

  removeProjectMember: catchAsync(async (req, res) => {
    const result = await projectService.removeProjectMember(req.params.id, req.user.id, req.params.userId);
    
    res.status(200).json({
      success: true,
      message: '移除成员成功',
      data: result
    });
  }),

  updateMemberRole: catchAsync(async (req, res) => {
    const validated = await updateMemberRoleSchema.validateAsync(req.body, { abortEarly: false });
    const member = await projectService.updateMemberRole(
      req.params.id, 
      req.user.id, 
      req.params.userId,
      validated.role
    );
    
    res.status(200).json({
      success: true,
      message: '成员角色更新成功',
      data: member
    });
  }),

  getActiveProjects: catchAsync(async (req, res) => {
    const projects = await projectService.getActiveProjects(req.user.organizationId);
    
    res.status(200).json({
      success: true,
      data: projects
    });
  }),

  getProjectActivities: catchAsync(async (req, res) => {
    const { page = 1, limit = 50, actionType } = req.query;
    
    const result = await notificationService.getProjectActivities(req.params.id, req.user.id, {
      page: parseInt(page),
      limit: parseInt(limit),
      actionType
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  getProjectProgress: catchAsync(async (req, res) => {
    const progress = await progressService.getProjectProgress(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: progress
    });
  }),

  getGanttData: catchAsync(async (req, res) => {
    const data = await progressService.getGanttData(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: data
    });
  }),

  getTaskCompletionStats: catchAsync(async (req, res) => {
    const { startDate, endDate } = req.query;
    
    const stats = await progressService.getTaskCompletionStats(req.params.id, req.user.id, {
      startDate,
      endDate
    });
    
    res.status(200).json({
      success: true,
      data: stats
    });
  }),

  getProjectTimeline: catchAsync(async (req, res) => {
    const { limit = 100 } = req.query;
    
    const timeline = await progressService.getProjectTimeline(req.params.id, req.user.id, {
      limit: parseInt(limit)
    });
    
    res.status(200).json({
      success: true,
      data: timeline
    });
  })
};

module.exports = projectController;
