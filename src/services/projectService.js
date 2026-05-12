const { Op } = require('sequelize');
const { Project, ProjectMember, User, Team, ProjectActivity, Task, Milestone, sequelize } = require('../models');
const { cacheClient } = require('../config/redis');
const { publishProjectEvent, publishActivity } = require('../config/rabbitmq');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const config = require('../config');

const PROJECT_LIST_CACHE_PREFIX = 'project:list:';
const PROJECT_DETAIL_CACHE_PREFIX = 'project:detail:';
const ACTIVE_PROJECTS_CACHE_KEY = 'projects:active';

const projectService = {
  async createProject(projectData, userId, organizationId) {
    const { name, description, team_id, start_date, end_date, priority, tags, budget } = projectData;

    const project = await sequelize.transaction(async (t) => {
      const project = await Project.create({
        organization_id: organizationId,
        team_id,
        creator_id: userId,
        name,
        description,
        start_date,
        end_date,
        priority: priority || 'medium',
        status: 'planning',
        tags: tags || [],
        budget
      }, { transaction: t });

      await ProjectMember.create({
        project_id: project.id,
        user_id: userId,
        role: 'owner'
      }, { transaction: t });

      await ProjectActivity.create({
        project_id: project.id,
        user_id: userId,
        action: 'project_created',
        target_type: 'project',
        target_id: project.id,
        new_values: { name, description }
      }, { transaction: t });

      return project;
    });

    await cacheClient.del(`${PROJECT_LIST_CACHE_PREFIX}${organizationId}`);
    await cacheClient.del(ACTIVE_PROJECTS_CACHE_KEY);

    await publishProjectEvent({
      type: 'project_created',
      projectId: project.id,
      userId,
      timestamp: Date.now()
    });

    await publishActivity({
      type: 'project_created',
      projectId: project.id,
      userId,
      data: { name }
    });

    logger.info(`项目创建成功: ${name}, ID: ${project.id}`);
    return this.formatProject(project);
  },

  async getProjects(userId, organizationId, options = {}) {
    const { page = 1, limit = 20, status, teamId, search, sortBy = 'created_at', sortOrder = 'DESC' } = options;
    
    const cacheKey = `${PROJECT_LIST_CACHE_PREFIX}${organizationId}:${userId}:${page}:${limit}:${status || 'all'}:${teamId || 'all'}:${search || ''}:${sortBy}:${sortOrder}`;
    
    let cachedResult = await cacheClient.get(cacheKey);
    if (cachedResult) {
      return cachedResult;
    }

    const offset = (page - 1) * limit;
    const where = { organization_id: organizationId };
    
    if (status) {
      where.status = status;
    }
    if (teamId) {
      where.team_id = teamId;
    }
    if (search) {
      where.name = { [Op.iLike]: `%${search}%` };
    }

    const memberProjects = await ProjectMember.findAll({
      where: { user_id: userId },
      attributes: ['project_id']
    });
    const projectIds = memberProjects.map(pm => pm.project_id);
    
    if (projectIds.length > 0) {
      where.id = { [Op.in]: projectIds };
    } else {
      return {
        projects: [],
        pagination: { page, limit, total: 0, totalPages: 0 }
      };
    }

    const { count, rows } = await Project.findAndCountAll({
      where,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'email'] },
        { model: Team, as: 'team', attributes: ['id', 'name'] }
      ],
      limit,
      offset,
      order: [[sortBy, sortOrder]]
    });

    const result = {
      projects: rows.map(p => this.formatProject(p)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };

    await cacheClient.set(cacheKey, result, config.cache.projectListTTL);
    return result;
  },

  async getProjectById(projectId, userId) {
    const cacheKey = `${PROJECT_DETAIL_CACHE_PREFIX}${projectId}`;
    let cachedProject = await cacheClient.get(cacheKey);
    
    if (cachedProject) {
      const isMember = await this.isProjectMember(projectId, userId);
      if (isMember) return cachedProject;
    }

    const isMember = await this.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const project = await Project.findByPk(projectId, {
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'email', 'avatar_url'] },
        { model: Team, as: 'team', attributes: ['id', 'name'] },
        { 
          model: ProjectMember, 
          as: 'members',
          include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar_url', 'role'] }]
        },
        { model: Milestone, as: 'milestones', order: [['target_date', 'ASC']] }
      ]
    });

    if (!project) {
      throw new AppError('项目不存在', 404, 'PROJECT_NOT_FOUND');
    }

    const formattedProject = this.formatProjectDetail(project);
    await cacheClient.set(cacheKey, formattedProject, config.cache.projectListTTL);
    
    return formattedProject;
  },

  async updateProject(projectId, userId, updateData) {
    const isOwner = await this.isProjectOwnerOrManager(projectId, userId);
    if (!isOwner) {
      throw new AppError('无权修改此项目', 403, 'FORBIDDEN');
    }

    const project = await Project.findByPk(projectId);
    if (!project) {
      throw new AppError('项目不存在', 404, 'PROJECT_NOT_FOUND');
    }

    const oldValues = {
      name: project.name,
      description: project.description,
      status: project.status,
      priority: project.priority,
      start_date: project.start_date,
      end_date: project.end_date
    };

    const allowedFields = ['name', 'description', 'status', 'priority', 'start_date', 'end_date', 'budget', 'tags', 'settings', 'team_id'];
    const filteredData = {};
    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        filteredData[field] = updateData[field];
      }
    });

    await project.update(filteredData);

    await ProjectActivity.create({
      project_id: projectId,
      user_id: userId,
      action: 'project_updated',
      target_type: 'project',
      target_id: projectId,
      old_values: oldValues,
      new_values: filteredData
    });

    await cacheClient.del(`${PROJECT_DETAIL_CACHE_PREFIX}${projectId}`);
    await cacheClient.del(`${PROJECT_LIST_CACHE_PREFIX}${project.organization_id}`);
    await cacheClient.del(ACTIVE_PROJECTS_CACHE_KEY);

    if (filteredData.status) {
      await publishProjectEvent({
        type: 'project_status_changed',
        projectId,
        userId,
        oldStatus: oldValues.status,
        newStatus: filteredData.status,
        timestamp: Date.now()
      });
    }

    logger.info(`项目更新成功: ${projectId}`);
    return this.formatProject(project);
  },

  async deleteProject(projectId, userId) {
    const isOwner = await this.isProjectOwner(projectId, userId);
    if (!isOwner) {
      throw new AppError('无权删除此项目', 403, 'FORBIDDEN');
    }

    const project = await Project.findByPk(projectId);
    if (!project) {
      throw new AppError('项目不存在', 404, 'PROJECT_NOT_FOUND');
    }

    await project.update({ deleted_at: new Date() });

    await cacheClient.del(`${PROJECT_DETAIL_CACHE_PREFIX}${projectId}`);
    await cacheClient.del(`${PROJECT_LIST_CACHE_PREFIX}${project.organization_id}`);
    await cacheClient.del(ACTIVE_PROJECTS_CACHE_KEY);

    logger.info(`项目已删除: ${projectId}`);
    return { success: true };
  },

  async addProjectMember(projectId, userId, memberUserId, role = 'member') {
    const isOwnerOrManager = await this.isProjectOwnerOrManager(projectId, userId);
    if (!isOwnerOrManager) {
      throw new AppError('无权添加成员', 403, 'FORBIDDEN');
    }

    const existingMember = await ProjectMember.findOne({
      where: { project_id: projectId, user_id: memberUserId }
    });

    if (existingMember) {
      throw new AppError('该用户已是项目成员', 409, 'ALREADY_MEMBER');
    }

    const member = await ProjectMember.create({
      project_id: projectId,
      user_id: memberUserId,
      role
    });

    await cacheClient.del(`${PROJECT_DETAIL_CACHE_PREFIX}${projectId}`);

    logger.info(`添加项目成员成功: projectId=${projectId}, userId=${memberUserId}`);
    return member;
  },

  async removeProjectMember(projectId, userId, memberUserId) {
    const isOwnerOrManager = await this.isProjectOwnerOrManager(projectId, userId);
    if (!isOwnerOrManager) {
      throw new AppError('无权移除成员', 403, 'FORBIDDEN');
    }

    const member = await ProjectMember.findOne({
      where: { project_id: projectId, user_id: memberUserId }
    });

    if (!member) {
      throw new AppError('该用户不是项目成员', 404, 'NOT_A_MEMBER');
    }

    if (member.role === 'owner') {
      throw new AppError('无法移除项目所有者', 400, 'CANNOT_REMOVE_OWNER');
    }

    await member.destroy();
    await cacheClient.del(`${PROJECT_DETAIL_CACHE_PREFIX}${projectId}`);

    logger.info(`移除项目成员成功: projectId=${projectId}, userId=${memberUserId}`);
    return { success: true };
  },

  async updateMemberRole(projectId, userId, memberUserId, newRole) {
    const isOwnerOrManager = await this.isProjectOwnerOrManager(projectId, userId);
    if (!isOwnerOrManager) {
      throw new AppError('无权修改成员角色', 403, 'FORBIDDEN');
    }

    const member = await ProjectMember.findOne({
      where: { project_id: projectId, user_id: memberUserId }
    });

    if (!member) {
      throw new AppError('该用户不是项目成员', 404, 'NOT_A_MEMBER');
    }

    await member.update({ role: newRole });
    await cacheClient.del(`${PROJECT_DETAIL_CACHE_PREFIX}${projectId}`);

    logger.info(`更新成员角色成功: projectId=${projectId}, userId=${memberUserId}, role=${newRole}`);
    return member;
  },

  async getProjectStats(projectId, userId) {
    const isMember = await this.isProjectMember(projectId, userId);
    if (!isMember) {
      throw new AppError('无权访问此项目', 403, 'FORBIDDEN');
    }

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      attributes: ['status', 'priority']
    });

    const totalTasks = tasks.length;
    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
    const pendingTasks = tasks.filter(t => t.status === 'pending').length;
    const reviewingTasks = tasks.filter(t => t.status === 'reviewing').length;
    const cancelledTasks = tasks.filter(t => t.status === 'cancelled').length;
    
    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    const activeTasks = totalTasks - completedTasks - cancelledTasks;

    const milestones = await Milestone.count({
      where: { project_id: projectId, deleted_at: null }
    });

    const completedMilestones = await Milestone.count({
      where: { project_id: projectId, status: 'completed', deleted_at: null }
    });

    const members = await ProjectMember.count({
      where: { project_id: projectId }
    });

    return {
      totalTasks,
      completedTasks,
      inProgressTasks,
      pendingTasks,
      reviewingTasks,
      cancelledTasks,
      activeTasks,
      completionRate,
      milestones,
      completedMilestones,
      members
    };
  },

  async getActiveProjects(organizationId) {
    const cacheKey = ACTIVE_PROJECTS_CACHE_KEY;
    let cachedProjects = await cacheClient.get(cacheKey);
    
    if (cachedProjects) {
      return cachedProjects;
    }

    const projects = await Project.findAll({
      where: {
        organization_id: organizationId,
        status: { [Op.in]: ['planning', 'in_progress'] },
        deleted_at: null
      },
      attributes: ['id', 'name', 'status', 'progress', 'start_date', 'end_date'],
      include: [{ model: User, as: 'creator', attributes: ['id', 'name'] }],
      limit: 50,
      order: [['updated_at', 'DESC']]
    });

    const result = projects.map(p => this.formatProject(p));
    await cacheClient.set(cacheKey, result, config.cache.activeProjectsTTL);
    
    return result;
  },

  async isProjectMember(projectId, userId) {
    const member = await ProjectMember.findOne({
      where: { project_id: projectId, user_id: userId }
    });
    return !!member;
  },

  async isProjectOwner(projectId, userId) {
    const member = await ProjectMember.findOne({
      where: { project_id: projectId, user_id: userId, role: 'owner' }
    });
    return !!member;
  },

  async isProjectOwnerOrManager(projectId, userId) {
    const member = await ProjectMember.findOne({
      where: { 
        project_id: projectId, 
        user_id: userId, 
        role: { [Op.in]: ['owner', 'manager'] } 
      }
    });
    return !!member;
  },

  formatProject(project) {
    const json = project.toJSON ? project.toJSON() : project;
    return {
      id: json.id,
      name: json.name,
      description: json.description,
      status: json.status,
      priority: json.priority,
      startDate: json.start_date,
      endDate: json.end_date,
      actualStartDate: json.actual_start_date,
      actualEndDate: json.actual_end_date,
      budget: json.budget ? parseFloat(json.budget) : null,
      spentBudget: json.spent_budget ? parseFloat(json.spent_budget) : 0,
      progress: json.progress,
      tags: json.tags,
      teamId: json.team_id,
      creatorId: json.creator_id,
      organizationId: json.organization_id,
      settings: json.settings,
      createdAt: json.created_at,
      updatedAt: json.updated_at,
      creator: json.creator ? {
        id: json.creator.id,
        name: json.creator.name,
        email: json.creator.email,
        avatarUrl: json.creator.avatar_url
      } : null,
      team: json.team ? {
        id: json.team.id,
        name: json.team.name
      } : null
    };
  },

  formatProjectDetail(project) {
    const formatted = this.formatProject(project);
    formatted.members = project.members?.map(m => ({
      id: m.id,
      userId: m.user_id,
      role: m.role,
      joinedAt: m.joined_at,
      taskCount: m.task_count,
      completedTaskCount: m.completed_task_count,
      user: m.user ? {
        id: m.user.id,
        name: m.user.name,
        email: m.user.email,
        avatarUrl: m.user.avatar_url,
        role: m.user.role
      } : null
    })) || [];
    
    formatted.milestones = project.milestones?.map(m => ({
      id: m.id,
      name: m.name,
      description: m.description,
      targetDate: m.target_date,
      actualDate: m.actual_date,
      status: m.status,
      isKeyMilestone: m.is_key_milestone
    })) || [];
    
    return formatted;
  }
};

module.exports = projectService;
