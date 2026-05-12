const { Op } = require('sequelize');
const { Task, TaskDependency, TaskStatusHistory, TaskComment, User, Project, ProjectMember, sequelize } = require('../models');
const { publishTaskEvent, publishNotification, publishActivity } = require('../config/rabbitmq');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const projectService = require('./projectService');

const taskService = {
  async createTask(taskData, userId) {
    const { project_id, parent_id, title, description, assignee_id, priority, start_date, due_date, estimated_hours, tags } = taskData;

    const isMember = await projectService.isProjectMember(project_id, userId);
    if (!isMember) {
      throw new AppError('无权在该项目中创建任务', 403, 'FORBIDDEN');
    }

    const task = await sequelize.transaction(async (t) => {
      const task = await Task.create({
        project_id,
        parent_id,
        creator_id: userId,
        assignee_id,
        title,
        description,
        status: 'pending',
        priority: priority || 'medium',
        start_date,
        due_date,
        estimated_hours,
        tags: tags || [],
        progress: 0
      }, { transaction: t });

      await TaskStatusHistory.create({
        task_id: task.id,
        user_id: userId,
        new_status: 'pending',
        comment: '任务已创建'
      }, { transaction: t });

      if (assignee_id) {
        const projectMember = await ProjectMember.findOne({
          where: { project_id, user_id: assignee_id }
        });
        if (projectMember) {
          await projectMember.increment('task_count', { transaction: t });
        }
      }

      return task;
    });

    await publishTaskEvent({
      type: 'task_created',
      taskId: task.id,
      projectId: project_id,
      userId,
      timestamp: Date.now()
    });

    if (assignee_id) {
      await publishNotification({
        type: 'task_assigned',
        userId: assignee_id,
        title: '任务分配',
        content: `您被分配了新任务: ${title}`,
        data: {
          taskId: task.id,
          projectId: project_id,
          taskTitle: title,
          assignedBy: userId
        }
      });
    }

    await publishActivity({
      type: 'task_created',
      projectId: project_id,
      userId,
      data: { taskId: task.id, taskTitle: title }
    });

    logger.info(`任务创建成功: ${title}, ID: ${task.id}`);
    return this.formatTask(task);
  },

  async getTasks(userId, options = {}) {
    const { page = 1, limit = 20, projectId, status, priority, assigneeId, creatorId, parentId, search, sortBy = 'created_at', sortOrder = 'DESC' } = options;
    
    const offset = (page - 1) * limit;
    const where = { deleted_at: null };

    if (projectId) {
      const isMember = await projectService.isProjectMember(projectId, userId);
      if (!isMember) {
        throw new AppError('无权访问该项目的任务', 403, 'FORBIDDEN');
      }
      where.project_id = projectId;
    }

    if (status) {
      where.status = status;
    }
    if (priority) {
      where.priority = priority;
    }
    if (assigneeId) {
      where.assignee_id = assigneeId;
    }
    if (creatorId) {
      where.creator_id = creatorId;
    }
    if (parentId) {
      where.parent_id = parentId;
    }
    if (search) {
      where.title = { [Op.iLike]: `%${search}%` };
    }

    const { count, rows } = await Task.findAndCountAll({
      where,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'email', 'avatar_url'] },
        { model: User, as: 'assignee', attributes: ['id', 'name', 'email', 'avatar_url'] },
        { model: Project, as: 'project', attributes: ['id', 'name'] }
      ],
      limit,
      offset,
      order: [[sortBy, sortOrder]]
    });

    return {
      tasks: rows.map(t => this.formatTask(t)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getTaskById(taskId, userId) {
    const task = await Task.findByPk(taskId, {
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name', 'email', 'avatar_url'] },
        { model: User, as: 'assignee', attributes: ['id', 'name', 'email', 'avatar_url'] },
        { model: Project, as: 'project', attributes: ['id', 'name', 'status'] },
        { model: Task, as: 'parent', attributes: ['id', 'title', 'status'] },
        { model: Task, as: 'subtasks', where: { deleted_at: null }, required: false, order: [['created_at', 'ASC']] },
        { model: TaskStatusHistory, as: 'status_history', order: [['created_at', 'DESC']] },
        { model: TaskComment, as: 'comments', where: { deleted_at: null }, required: false, order: [['created_at', 'ASC']] }
      ]
    });

    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const isMember = await projectService.isProjectMember(task.project_id, userId);
    if (!isMember) {
      throw new AppError('无权访问此任务', 403, 'FORBIDDEN');
    }

    return this.formatTaskDetail(task);
  },

  async updateTask(taskId, userId, updateData) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const isMember = await projectService.isProjectMember(task.project_id, userId);
    if (!isMember) {
      throw new AppError('无权修改此任务', 403, 'FORBIDDEN');
    }

    const oldValues = {
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      assignee_id: task.assignee_id,
      due_date: task.due_date
    };

    const allowedFields = ['title', 'description', 'status', 'priority', 'assignee_id', 'start_date', 'due_date', 'estimated_hours', 'actual_hours', 'progress', 'tags', 'metadata'];
    const filteredData = {};
    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        filteredData[field] = updateData[field];
      }
    });

    if (filteredData.status && filteredData.status !== oldValues.status) {
      const canChange = await this.canChangeStatus(task, userId, oldValues.status, filteredData.status);
      if (!canChange) {
        throw new AppError('无权更改任务状态', 403, 'FORBIDDEN');
      }

      if (filteredData.status === 'completed') {
        filteredData.completed_date = new Date();
        filteredData.progress = 100;
      } else {
        filteredData.completed_date = null;
      }

      await TaskStatusHistory.create({
        task_id: taskId,
        user_id: userId,
        old_status: oldValues.status,
        new_status: filteredData.status
      });

      if (filteredData.status === 'completed' && task.assignee_id) {
        const projectMember = await ProjectMember.findOne({
          where: { project_id: task.project_id, user_id: task.assignee_id }
        });
        if (projectMember) {
          await projectMember.increment('completed_task_count');
        }
      }
    }

    await task.update(filteredData);

    if (filteredData.assignee_id && filteredData.assignee_id !== oldValues.assignee_id) {
      await publishNotification({
        type: 'task_assigned',
        userId: filteredData.assignee_id,
        title: '任务分配',
        content: `您被分配了新任务: ${filteredData.title || task.title}`,
        data: {
          taskId: task.id,
          projectId: task.project_id,
          taskTitle: filteredData.title || task.title,
          assignedBy: userId
        }
      });

      const projectMember = await ProjectMember.findOne({
        where: { project_id: task.project_id, user_id: filteredData.assignee_id }
      });
      if (projectMember) {
        await projectMember.increment('task_count');
      }
    }

    if (filteredData.status) {
      await publishTaskEvent({
        type: 'task_status_changed',
        taskId,
        projectId: task.project_id,
        userId,
        oldStatus: oldValues.status,
        newStatus: filteredData.status,
        timestamp: Date.now()
      });
    }

    logger.info(`任务更新成功: ${taskId}`);
    return this.formatTask(task);
  },

  async deleteTask(taskId, userId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const isOwnerOrManager = await projectService.isProjectOwnerOrManager(task.project_id, userId);
    const isCreator = task.creator_id === userId;
    
    if (!isOwnerOrManager && !isCreator) {
      throw new AppError('无权删除此任务', 403, 'FORBIDDEN');
    }

    await task.update({ deleted_at: new Date() });

    logger.info(`任务已删除: ${taskId}`);
    return { success: true };
  },

  async addTaskDependency(taskId, userId, dependsOnTaskId, dependencyType = 'finish_to_start', lagDays = 0) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const dependsOnTask = await Task.findByPk(dependsOnTaskId);
    if (!dependsOnTask) {
      throw new AppError('依赖任务不存在', 404, 'DEPENDENCY_NOT_FOUND');
    }

    if (task.project_id !== dependsOnTask.project_id) {
      throw new AppError('依赖任务必须在同一项目中', 400, 'DIFFERENT_PROJECT');
    }

    if (taskId === dependsOnTaskId) {
      throw new AppError('任务不能依赖于自己', 400, 'SELF_DEPENDENCY');
    }

    const hasCircular = await this.checkCircularDependency(taskId, dependsOnTaskId);
    if (hasCircular) {
      throw new AppError('存在循环依赖', 400, 'CIRCULAR_DEPENDENCY');
    }

    const existing = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId }
    });
    if (existing) {
      throw new AppError('依赖关系已存在', 409, 'DEPENDENCY_EXISTS');
    }

    const dependency = await TaskDependency.create({
      task_id: taskId,
      depends_on_task_id: dependsOnTaskId,
      dependency_type: dependencyType,
      lag_days: lagDays
    });

    logger.info(`添加任务依赖成功: ${taskId} -> ${dependsOnTaskId}`);
    return dependency;
  },

  async removeTaskDependency(taskId, userId, dependsOnTaskId) {
    const dependency = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId }
    });

    if (!dependency) {
      throw new AppError('依赖关系不存在', 404, 'DEPENDENCY_NOT_FOUND');
    }

    await dependency.destroy();

    logger.info(`移除任务依赖成功: ${taskId} -> ${dependsOnTaskId}`);
    return { success: true };
  },

  async getTaskDependencies(taskId, userId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const isMember = await projectService.isProjectMember(task.project_id, userId);
    if (!isMember) {
      throw new AppError('无权访问此任务', 403, 'FORBIDDEN');
    }

    const dependencies = await TaskDependency.findAll({
      where: { task_id: taskId },
      include: [{ model: Task, as: 'depends_on', attributes: ['id', 'title', 'status', 'due_date'] }]
    });

    const dependents = await TaskDependency.findAll({
      where: { depends_on_task_id: taskId },
      include: [{ model: Task, as: 'task', attributes: ['id', 'title', 'status', 'due_date'] }]
    });

    return {
      dependsOn: dependencies.map(d => ({
        id: d.id,
        dependencyType: d.dependency_type,
        lagDays: d.lag_days,
        task: d.depends_on ? {
          id: d.depends_on.id,
          title: d.depends_on.title,
          status: d.depends_on.status,
          dueDate: d.depends_on.due_date
        } : null
      })),
      dependents: dependents.map(d => ({
        id: d.id,
        dependencyType: d.dependency_type,
        lagDays: d.lag_days,
        task: d.task ? {
          id: d.task.id,
          title: d.task.title,
          status: d.task.status,
          dueDate: d.task.due_date
        } : null
      }))
    };
  },

  async addComment(taskId, userId, commentData) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const isMember = await projectService.isProjectMember(task.project_id, userId);
    if (!isMember) {
      throw new AppError('无权在此任务中添加评论', 403, 'FORBIDDEN');
    }

    const { content, parent_id, attachments, mentions } = commentData;

    const comment = await TaskComment.create({
      task_id: taskId,
      user_id: userId,
      parent_id,
      content,
      attachments: attachments || [],
      mentions: mentions || []
    });

    if (mentions && mentions.length > 0) {
      for (const mentionedUserId of mentions) {
        await publishNotification({
          type: 'task_mention',
          userId: mentionedUserId,
          title: '被提及',
          content: `有人在评论中提到了您`,
          data: {
            taskId,
            commentId: comment.id,
            projectId: task.project_id,
            mentionedBy: userId
          }
        });
      }
    }

    await publishNotification({
      type: 'task_comment',
      userId: task.assignee_id || task.creator_id,
      title: '任务评论',
      content: `任务 "${task.title}" 有新评论`,
      data: {
        taskId,
        commentId: comment.id,
        projectId: task.project_id,
        commentedBy: userId
      }
    });

    logger.info(`添加任务评论成功: taskId=${taskId}, commentId=${comment.id}`);
    return this.formatComment(comment);
  },

  async getTaskComments(taskId, userId, options = {}) {
    const { page = 1, limit = 50 } = options;
    
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('任务不存在', 404, 'TASK_NOT_FOUND');
    }

    const isMember = await projectService.isProjectMember(task.project_id, userId);
    if (!isMember) {
      throw new AppError('无权访问此任务的评论', 403, 'FORBIDDEN');
    }

    const offset = (page - 1) * limit;
    
    const { count, rows } = await TaskComment.findAndCountAll({
      where: { task_id: taskId, deleted_at: null, parent_id: null },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email', 'avatar_url'] }],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      comments: rows.map(c => this.formatComment(c)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async deleteComment(commentId, userId) {
    const comment = await TaskComment.findByPk(commentId);
    if (!comment) {
      throw new AppError('评论不存在', 404, 'COMMENT_NOT_FOUND');
    }

    if (comment.user_id !== userId) {
      throw new AppError('无权删除此评论', 403, 'FORBIDDEN');
    }

    await comment.update({ deleted_at: new Date() });

    logger.info(`删除任务评论成功: ${commentId}`);
    return { success: true };
  },

  async checkCircularDependency(taskId, dependsOnTaskId) {
    const visited = new Set();
    const queue = [dependsOnTaskId];

    while (queue.length > 0) {
      const current = queue.shift();
      if (current === taskId) return true;
      if (visited.has(current)) continue;
      visited.add(current);

      const dependencies = await TaskDependency.findAll({
        where: { task_id: current }
      });

      dependencies.forEach(d => queue.push(d.depends_on_task_id));
    }

    return false;
  },

  async canChangeStatus(task, userId, oldStatus, newStatus) {
    if (task.creator_id === userId) return true;
    if (task.assignee_id === userId) return true;

    const isOwnerOrManager = await projectService.isProjectOwnerOrManager(task.project_id, userId);
    return isOwnerOrManager;
  },

  formatTask(task) {
    const json = task.toJSON ? task.toJSON() : task;
    return {
      id: json.id,
      projectId: json.project_id,
      parentId: json.parent_id,
      title: json.title,
      description: json.description,
      status: json.status,
      priority: json.priority,
      startDate: json.start_date,
      dueDate: json.due_date,
      completedDate: json.completed_date,
      estimatedHours: json.estimated_hours ? parseFloat(json.estimated_hours) : null,
      actualHours: json.actual_hours ? parseFloat(json.actual_hours) : 0,
      progress: json.progress,
      tags: json.tags,
      attachments: json.attachments,
      metadata: json.metadata,
      creatorId: json.creator_id,
      assigneeId: json.assignee_id,
      createdAt: json.created_at,
      updatedAt: json.updated_at,
      creator: json.creator ? {
        id: json.creator.id,
        name: json.creator.name,
        email: json.creator.email,
        avatarUrl: json.creator.avatar_url
      } : null,
      assignee: json.assignee ? {
        id: json.assignee.id,
        name: json.assignee.name,
        email: json.assignee.email,
        avatarUrl: json.assignee.avatar_url
      } : null,
      project: json.project ? {
        id: json.project.id,
        name: json.project.name
      } : null
    };
  },

  formatTaskDetail(task) {
    const formatted = this.formatTask(task);
    formatted.parent = task.parent ? {
      id: task.parent.id,
      title: task.parent.title,
      status: task.parent.status
    } : null;
    formatted.subtasks = task.subtasks?.map(s => ({
      id: s.id,
      title: s.title,
      status: s.status,
      dueDate: s.due_date,
      assigneeId: s.assignee_id
    })) || [];
    formatted.statusHistory = task.status_history?.map(h => ({
      id: h.id,
      oldStatus: h.old_status,
      newStatus: h.new_status,
      comment: h.comment,
      userId: h.user_id,
      createdAt: h.created_at
    })) || [];
    formatted.comments = task.comments?.map(c => this.formatComment(c)) || [];
    
    return formatted;
  },

  formatComment(comment) {
    const json = comment.toJSON ? comment.toJSON() : comment;
    return {
      id: json.id,
      taskId: json.task_id,
      parentId: json.parent_id,
      content: json.content,
      mentions: json.mentions,
      attachments: json.attachments,
      userId: json.user_id,
      createdAt: json.created_at,
      updatedAt: json.updated_at,
      user: json.user ? {
        id: json.user.id,
        name: json.user.name,
        email: json.user.email,
        avatarUrl: json.user.avatar_url
      } : null
    };
  }
};

module.exports = taskService;
