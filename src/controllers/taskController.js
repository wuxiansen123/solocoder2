const Joi = require('joi');
const taskService = require('../services/taskService');
const progressService = require('../services/progressService');
const { catchAsync } = require('../middleware/errorHandler');

const createTaskSchema = Joi.object({
  project_id: Joi.string().uuid().required(),
  parent_id: Joi.string().uuid(),
  title: Joi.string().min(1).max(300).required(),
  description: Joi.string().allow(''),
  assignee_id: Joi.string().uuid(),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical'),
  start_date: Joi.date().iso(),
  due_date: Joi.date().iso().min(Joi.ref('start_date')),
  estimated_hours: Joi.number().positive(),
  tags: Joi.array().items(Joi.string())
});

const updateTaskSchema = Joi.object({
  title: Joi.string().min(1).max(300),
  description: Joi.string().allow(''),
  status: Joi.string().valid('pending', 'in_progress', 'reviewing', 'completed', 'cancelled'),
  priority: Joi.string().valid('low', 'medium', 'high', 'critical'),
  assignee_id: Joi.string().uuid().allow(null),
  start_date: Joi.date().iso(),
  due_date: Joi.date().iso(),
  estimated_hours: Joi.number(),
  actual_hours: Joi.number(),
  progress: Joi.number().integer().min(0).max(100),
  tags: Joi.array().items(Joi.string()),
  metadata: Joi.object()
});

const addDependencySchema = Joi.object({
  depends_on_task_id: Joi.string().uuid().required(),
  dependency_type: Joi.string().valid('finish_to_start', 'start_to_start', 'finish_to_finish', 'start_to_finish'),
  lag_days: Joi.number().integer().min(0)
});

const addCommentSchema = Joi.object({
  content: Joi.string().min(1).required(),
  parent_id: Joi.string().uuid(),
  attachments: Joi.array().items(Joi.object()),
  mentions: Joi.array().items(Joi.string().uuid())
});

const createMilestoneSchema = Joi.object({
  name: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow(''),
  target_date: Joi.date().iso().required(),
  is_key_milestone: Joi.boolean(),
  reminder_days: Joi.number().integer().min(1)
});

const updateMilestoneSchema = Joi.object({
  name: Joi.string().min(1).max(200),
  description: Joi.string().allow(''),
  target_date: Joi.date().iso(),
  actual_date: Joi.date().iso(),
  status: Joi.string().valid('upcoming', 'completed', 'delayed', 'missed'),
  is_key_milestone: Joi.boolean(),
  reminder_days: Joi.number().integer().min(1)
});

const taskController = {
  createTask: catchAsync(async (req, res) => {
    const validated = await createTaskSchema.validateAsync(req.body, { abortEarly: false });
    const task = await taskService.createTask(validated, req.user.id);
    
    res.status(201).json({
      success: true,
      message: '任务创建成功',
      data: task
    });
  }),

  getTasks: catchAsync(async (req, res) => {
    const { page = 1, limit = 20, projectId, status, priority, assigneeId, creatorId, parentId, search, sortBy = 'created_at', sortOrder = 'DESC' } = req.query;
    
    const result = await taskService.getTasks(req.user.id, {
      page: parseInt(page),
      limit: parseInt(limit),
      projectId,
      status,
      priority,
      assigneeId,
      creatorId,
      parentId,
      search,
      sortBy,
      sortOrder
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  getTaskById: catchAsync(async (req, res) => {
    const task = await taskService.getTaskById(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: task
    });
  }),

  updateTask: catchAsync(async (req, res) => {
    const validated = await updateTaskSchema.validateAsync(req.body, { abortEarly: false });
    const task = await taskService.updateTask(req.params.id, req.user.id, validated);
    
    res.status(200).json({
      success: true,
      message: '任务更新成功',
      data: task
    });
  }),

  deleteTask: catchAsync(async (req, res) => {
    const result = await taskService.deleteTask(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      message: '任务已删除',
      data: result
    });
  }),

  addTaskDependency: catchAsync(async (req, res) => {
    const validated = await addDependencySchema.validateAsync(req.body, { abortEarly: false });
    const dependency = await taskService.addTaskDependency(
      req.params.id, 
      req.user.id,
      validated.depends_on_task_id,
      validated.dependency_type,
      validated.lag_days
    );
    
    res.status(201).json({
      success: true,
      message: '添加依赖成功',
      data: dependency
    });
  }),

  removeTaskDependency: catchAsync(async (req, res) => {
    const result = await taskService.removeTaskDependency(req.params.id, req.user.id, req.params.dependencyId);
    
    res.status(200).json({
      success: true,
      message: '移除依赖成功',
      data: result
    });
  }),

  getTaskDependencies: catchAsync(async (req, res) => {
    const dependencies = await taskService.getTaskDependencies(req.params.id, req.user.id);
    
    res.status(200).json({
      success: true,
      data: dependencies
    });
  }),

  addComment: catchAsync(async (req, res) => {
    const validated = await addCommentSchema.validateAsync(req.body, { abortEarly: false });
    const comment = await taskService.addComment(req.params.id, req.user.id, validated);
    
    res.status(201).json({
      success: true,
      message: '评论添加成功',
      data: comment
    });
  }),

  getTaskComments: catchAsync(async (req, res) => {
    const { page = 1, limit = 50 } = req.query;
    
    const result = await taskService.getTaskComments(req.params.id, req.user.id, {
      page: parseInt(page),
      limit: parseInt(limit)
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  deleteComment: catchAsync(async (req, res) => {
    const result = await taskService.deleteComment(req.params.commentId, req.user.id);
    
    res.status(200).json({
      success: true,
      message: '评论已删除',
      data: result
    });
  }),

  getMilestones: catchAsync(async (req, res) => {
    const { status } = req.query;
    
    const milestones = await progressService.getMilestones(req.params.projectId, req.user.id, { status });
    
    res.status(200).json({
      success: true,
      data: milestones
    });
  }),

  createMilestone: catchAsync(async (req, res) => {
    const validated = await createMilestoneSchema.validateAsync(req.body, { abortEarly: false });
    const milestone = await progressService.createMilestone(req.params.projectId, req.user.id, validated);
    
    res.status(201).json({
      success: true,
      message: '里程碑创建成功',
      data: milestone
    });
  }),

  updateMilestone: catchAsync(async (req, res) => {
    const validated = await updateMilestoneSchema.validateAsync(req.body, { abortEarly: false });
    const milestone = await progressService.updateMilestone(req.params.milestoneId, req.user.id, validated);
    
    res.status(200).json({
      success: true,
      message: '里程碑更新成功',
      data: milestone
    });
  }),

  deleteMilestone: catchAsync(async (req, res) => {
    const result = await progressService.deleteMilestone(req.params.milestoneId, req.user.id);
    
    res.status(200).json({
      success: true,
      message: '里程碑已删除',
      data: result
    });
  })
};

module.exports = taskController;
