const { Op } = require('sequelize');
const { Project, Task, TaskDependency, Milestone, ProjectMember, User } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const projectService = require('./projectService');

const progressService = {
  async getGanttData(projectId, userId) {
    const isMember = await projectService.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const project = await Project.findByPk(projectId, {
      attributes: ['id', 'name', 'start_date', 'end_date', 'status']
    });

    if (!project) {
      throw new AppError('项目不存在', 404, 'PROJECT_NOT_FOUND');
    }

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name', 'avatar_url'] },
        { model: Task, as: 'subtasks', where: { deleted_at: null }, required: false }
      ],
      order: [['start_date', 'ASC'], ['created_at', 'ASC']]
    });

    const dependencies = await TaskDependency.findAll({
      where: { '$task.project_id$': projectId },
      include: [
        { model: Task, as: 'task', attributes: ['id', 'project_id'] }
      ]
    });

    const milestones = await Milestone.findAll({
      where: { project_id: projectId, deleted_at: null },
      order: [['target_date', 'ASC']]
    });

    const ganttTasks = this.formatGanttTasks(tasks);
    const ganttLinks = this.formatGanttDependencies(dependencies);
    const ganttMilestones = this.formatGanttMilestones(milestones);

    return {
      project: {
        id: project.id,
        name: project.name,
        startDate: project.start_date,
        endDate: project.end_date,
        status: project.status
      },
      tasks: ganttTasks,
      links: ganttLinks,
      milestones: ganttMilestones
    };
  },

  async getProjectProgress(projectId, userId) {
    const isMember = await projectService.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null, parent_id: null },
      attributes: ['id', 'status', 'priority', 'due_date', 'progress', 'estimated_hours', 'actual_hours']
    });

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
    const pendingTasks = tasks.filter(t => t.status === 'pending').length;
    const reviewingTasks = tasks.filter(t => t.status === 'reviewing').length;
    const cancelledTasks = tasks.filter(t => t.status === 'cancelled').length;
    
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;

    const overdueTasks = await Task.count({
      where: {
        project_id: projectId,
        status: { [Op.not]: ['completed', 'cancelled'] },
        due_date: { [Op.lt]: new Date() },
        deleted_at: null
      }
    });

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayTasks = await Task.count({
      where: {
        project_id: projectId,
        status: { [Op.not]: ['completed', 'cancelled'] },
        due_date: today,
        deleted_at: null
      }
    });

    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    const dayAfter = new Date(today);
    dayAfter.setDate(dayAfter.getDate() + 8);
    const upcomingTasks = await Task.count({
      where: {
        project_id: projectId,
        status: { [Op.not]: ['completed', 'cancelled'] },
        due_date: { [Op.between]: [tomorrow, dayAfter] },
        deleted_at: null
      }
    });

    const totalEstimatedHours = tasks.reduce((sum, t) => sum + (t.estimated_hours || 0), 0);
    const totalActualHours = tasks.reduce((sum, t) => sum + (t.actual_hours || 0), 0);

    return {
      totalTasks,
      completedTasks,
      inProgressTasks,
      pendingTasks,
      reviewingTasks,
      cancelledTasks,
      completionRate,
      overdueTasks,
      todayTasks,
      upcomingTasks,
      totalEstimatedHours,
      totalActualHours,
      hoursCompletionRate: totalEstimatedHours > 0 ? Math.round((totalActualHours / totalEstimatedHours) * 100) : 0
    };
  },

  async getTaskCompletionStats(projectId, userId, options = {}) {
    const isMember = await projectService.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const { startDate, endDate } = options;
    const where = { project_id: projectId, deleted_at: null };

    if (startDate) {
      where.created_at = { [Op.gte]: startDate };
    }
    if (endDate) {
      where.created_at = { ...where.created_at, [Op.lte]: endDate };
    }

    const tasks = await Task.findAll({
      where,
      attributes: ['id', 'status', 'priority', 'created_at', 'completed_date', 'assignee_id']
    });

    const byStatus = {
      pending: tasks.filter(t => t.status === 'pending').length,
      in_progress: tasks.filter(t => t.status === 'in_progress').length,
      reviewing: tasks.filter(t => t.status === 'reviewing').length,
      completed: tasks.filter(t => t.status === 'completed').length,
      cancelled: tasks.filter(t => t.status === 'cancelled').length
    };

    const byPriority = {
      low: tasks.filter(t => t.priority === 'low').length,
      medium: tasks.filter(t => t.priority === 'medium').length,
      high: tasks.filter(t => t.priority === 'high').length,
      critical: tasks.filter(t => t.priority === 'critical').length
    };

    const members = await ProjectMember.findAll({
      where: { project_id: projectId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'avatar_url'] }]
    });

    const byMember = [];
    for (const member of members) {
      const memberTasks = tasks.filter(t => t.assignee_id === member.user_id);
      const completedMemberTasks = memberTasks.filter(t => t.status === 'completed');
      
      byMember.push({
        userId: member.user_id,
        name: member.user?.name,
        avatarUrl: member.user?.avatar_url,
        totalTasks: memberTasks.length,
        completedTasks: completedMemberTasks.length,
        completionRate: memberTasks.length > 0 ? Math.round((completedMemberTasks.length / memberTasks.length) * 100) : 0
      });
    }

    return {
      byStatus,
      byPriority,
      byMember,
      totalTasks: tasks.length
    };
  },

  async getMilestones(projectId, userId, options = {}) {
    const isMember = await projectService.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const { status } = options;
    const where = { project_id: projectId, deleted_at: null };
    if (status) {
      where.status = status;
    }

    const milestones = await Milestone.findAll({
      where,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'avatar_url'] }
      ],
      order: [['target_date', 'ASC']]
    });

    return milestones.map(m => ({
      id: m.id,
      name: m.name,
      description: m.description,
      targetDate: m.target_date,
      actualDate: m.actual_date,
      status: m.status,
      isKeyMilestone: m.is_key_milestone,
      reminderDays: m.reminder_days,
      createdAt: m.created_at,
      creator: m.creator ? {
        id: m.creator.id,
        name: m.creator.name,
        avatarUrl: m.creator.avatar_url
      } : null
    }));
  },

  async createMilestone(projectId, userId, milestoneData) {
    const isOwnerOrManager = await projectService.isProjectOwnerOrManager(projectId, userId);
    if (!isOwnerOrManager) {
      throw new AppError('无权创建里程碑', 403, 'FORBIDDEN');
    }

    const { name, description, target_date, is_key_milestone, reminder_days } = milestoneData;

    const milestone = await Milestone.create({
      project_id: projectId,
      creator_id: userId,
      name,
      description,
      target_date,
      is_key_milestone: is_key_milestone || false,
      reminder_days: reminder_days || 7,
      status: 'upcoming'
    });

    logger.info(`里程碑创建成功: ${name}, ID: ${milestone.id}`);
    return {
      id: milestone.id,
      name: milestone.name,
      description: milestone.description,
      targetDate: milestone.target_date,
      status: milestone.status,
      isKeyMilestone: milestone.is_key_milestone,
      reminderDays: milestone.reminder_days
    };
  },

  async updateMilestone(milestoneId, userId, updateData) {
    const milestone = await Milestone.findByPk(milestoneId);
    if (!milestone) {
      throw new AppError('里程碑不存在', 404, 'MILESTONE_NOT_FOUND');
    }

    const isOwnerOrManager = await projectService.isProjectOwnerOrManager(milestone.project_id, userId);
    if (!isOwnerOrManager) {
      throw new AppError('无权修改里程碑', 403, 'FORBIDDEN');
    }

    const allowedFields = ['name', 'description', 'target_date', 'actual_date', 'status', 'is_key_milestone', 'reminder_days'];
    const filteredData = {};
    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        filteredData[field] = updateData[field];
      }
    });

    await milestone.update(filteredData);

    logger.info(`里程碑更新成功: ${milestoneId}`);
    return {
      id: milestone.id,
      name: milestone.name,
      description: milestone.description,
      targetDate: milestone.target_date,
      actualDate: milestone.actual_date,
      status: milestone.status,
      isKeyMilestone: milestone.is_key_milestone
    };
  },

  async deleteMilestone(milestoneId, userId) {
    const milestone = await Milestone.findByPk(milestoneId);
    if (!milestone) {
      throw new AppError('里程碑不存在', 404, 'MILESTONE_NOT_FOUND');
    }

    const isOwnerOrManager = await projectService.isProjectOwnerOrManager(milestone.project_id, userId);
    if (!isOwnerOrManager) {
      throw new AppError('无权删除里程碑', 403, 'FORBIDDEN');
    }

    await milestone.update({ deleted_at: new Date() });

    logger.info(`里程碑已删除: ${milestoneId}`);
    return { success: true };
  },

  async getProjectTimeline(projectId, userId, options = {}) {
    const isMember = await projectService.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const { limit = 100 } = options;

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      attributes: ['id', 'title', 'status', 'start_date', 'due_date', 'completed_date', 'created_at'],
      include: [{ model: User, as: 'assignee', attributes: ['id', 'name'] }],
      limit: Math.floor(limit / 2),
      order: [['created_at', 'DESC']]
    });

    const milestones = await Milestone.findAll({
      where: { project_id: projectId, deleted_at: null },
      attributes: ['id', 'name', 'status', 'target_date', 'actual_date', 'created_at'],
      include: [{ model: User, as: 'creator', attributes: ['id', 'name'] }],
      limit: Math.floor(limit / 2),
      order: [['created_at', 'DESC']]
    });

    const timeline = [
      ...tasks.map(t => ({
        id: t.id,
        type: 'task',
        title: t.title,
        status: t.status,
        startDate: t.start_date,
        dueDate: t.due_date,
        completedDate: t.completed_date,
        createdAt: t.created_at,
        assignee: t.assignee ? { id: t.assignee.id, name: t.assignee.name } : null
      })),
      ...milestones.map(m => ({
        id: m.id,
        type: 'milestone',
        title: m.name,
        status: m.status,
        targetDate: m.target_date,
        actualDate: m.actual_date,
        createdAt: m.created_at,
        creator: m.creator ? { id: m.creator.id, name: m.creator.name } : null
      }))
    ];

    timeline.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    return timeline.slice(0, limit);
  },

  formatGanttTasks(tasks) {
    const taskMap = new Map();
    
    tasks.forEach(task => {
      taskMap.set(task.id, {
        id: task.id,
        parentId: task.parent_id,
        text: task.title,
        start_date: task.start_date || task.created_at,
        end_date: task.due_date || new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
        progress: task.progress / 100 || 0,
        status: task.status,
        priority: task.priority,
        assignee: task.assignee ? {
          id: task.assignee.id,
          name: task.assignee.name,
          avatarUrl: task.assignee.avatar_url
        } : null,
        open: true
      });
    });

    return Array.from(taskMap.values());
  },

  formatGanttDependencies(dependencies) {
    return dependencies.map(d => ({
      id: d.id,
      source: d.depends_on_task_id,
      target: d.task_id,
      type: this.mapDependencyType(d.dependency_type)
    }));
  },

  formatGanttMilestones(milestones) {
    return milestones.map(m => ({
      id: `milestone-${m.id}`,
      type: 'milestone',
      text: m.name,
      date: m.target_date,
      status: m.status,
      isKey: m.is_key_milestone
    }));
  },

  mapDependencyType(type) {
    const mapping = {
      'finish_to_start': 0,
      'start_to_start': 1,
      'finish_to_finish': 2,
      'start_to_finish': 3
    };
    return mapping[type] || 0;
  }
};

module.exports = progressService;
