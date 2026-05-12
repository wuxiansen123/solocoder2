const { Op } = require('sequelize');
const { Task, User, Project, sequelize } = require('../models');
const logger = require('../utils/logger');
const { globalCache } = require('../utils/MultiLevelCache');
const { globalMonitor } = require('../utils/PerformanceMonitor');

const CURSOR_SORT_MAP = {
  created_at: 'id',
  updated_at: 'id',
  due_date: 'id',
  priority: 'id'
};

class TaskQueryServiceV2 {
  static async getTasksByCursor(userId, options = {}) {
    const timer = globalMonitor.createTimer('task_cursor_query');

    try {
      const {
        projectId,
        status,
        priority,
        assigneeId,
        creatorId,
        parentId,
        search,
        cursor,
        limit = 50,
        sortBy = 'created_at',
        sortOrder = 'DESC'
      } = options;

      if (projectId) {
        const { isProjectMember } = require('./projectService');
        const isMember = await isProjectMember(projectId, userId);
        if (!isMember) {
          throw new Error('无权访问该项目的任务');
        }
      }

      const where = { deleted_at: null };

      if (projectId) where.project_id = projectId;
      if (status) where.status = status;
      if (priority) where.priority = priority;
      if (assigneeId) where.assignee_id = assigneeId;
      if (creatorId) where.creator_id = creatorId;
      if (parentId) where.parent_id = parentId;
      if (search) {
        where.title = { [Op.iLike]: `%${search}%` };
      }

      const cursorInfo = cursor ? this.parseCursor(cursor, sortBy) : null;

      if (cursorInfo) {
        const cursorField = sortBy;
        const cursorValue = cursorInfo.value;
        const cursorId = cursorInfo.id;

        if (sortOrder === 'DESC') {
          where[Op.and] = where[Op.and] || [];
          where[Op.and].push({
            [Op.or]: [
              { [cursorField]: { [Op.lt]: cursorValue } },
              {
                [cursorField]: cursorValue,
                id: { [Op.lt]: cursorId }
              }
            ]
          });
        } else {
          where[Op.and] = where[Op.and] || [];
          where[Op.and].push({
            [Op.or]: [
              { [cursorField]: { [Op.gt]: cursorValue } },
              {
                [cursorField]: cursorValue,
                id: { [Op.gt]: cursorId }
              }
            ]
          });
        }
      }

      const tasks = await Task.findAll({
        where,
        include: [
          { model: User, as: 'creator', attributes: ['id', 'name', 'email', 'avatar_url'] },
          { model: User, as: 'assignee', attributes: ['id', 'name', 'email', 'avatar_url'] },
          { model: Project, as: 'project', attributes: ['id', 'name'] }
        ],
        limit: limit + 1,
        order: [
          [sortBy, sortOrder],
          ['id', sortOrder]
        ]
      });

      const hasMore = tasks.length > limit;
      const actualTasks = hasMore ? tasks.slice(0, limit) : tasks;

      let nextCursor = null;
      if (hasMore && actualTasks.length > 0) {
        const lastTask = actualTasks[actualTasks.length - 1];
        nextCursor = this.encodeCursor({
          value: lastTask[sortBy],
          id: lastTask.id
        });
      }

      timer.end();
      logger.silly(`[TaskQueryV2] Cursor query: ${actualTasks.length} tasks, cursor: ${cursor || 'none'}`);

      return {
        tasks: actualTasks.map(t => this.formatTask(t)),
        nextCursor,
        hasMore,
        pageSize: limit
      };

    } catch (error) {
      timer.end();
      logger.error('[TaskQueryV2] Cursor query failed:', error.message);
      throw error;
    }
  }

  static async getTasksCount(userId, filters = {}) {
    const { projectId, status, priority, assigneeId, search } = filters;

    const cacheKey = `task_count:${userId}:${projectId || 'all'}:${status || 'all'}:${priority || 'all'}:${assigneeId || 'all'}:${search || ''}`;

    const cached = globalCache.localCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const where = { deleted_at: null };
    if (projectId) where.project_id = projectId;
    if (status) where.status = status;
    if (priority) where.priority = priority;
    if (assigneeId) where.assignee_id = assigneeId;
    if (search) where.title = { [Op.iLike]: `%${search}%` };

    const count = await Task.count({ where });

    globalCache.localCache.set(cacheKey, count, 30);
    return count;
  }

  static async getTaskStats(projectId) {
    const timer = globalMonitor.createTimer('task_stats_query');

    const cacheKey = `task_stats:${projectId}`;
    const cached = await globalCache.get(cacheKey);
    if (cached) {
      timer.end();
      return cached;
    }

    const stats = await Task.findAll({
      attributes: [
        'status',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        project_id: projectId,
        deleted_at: null
      },
      group: ['status'],
      raw: true
    });

    const result = {};
    for (const stat of stats) {
      result[stat.status] = parseInt(stat.count);
    }

    const priorityStats = await Task.findAll({
      attributes: [
        'priority',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        project_id: projectId,
        deleted_at: null
      },
      group: ['priority'],
      raw: true
    });

    const priorityResult = {};
    for (const stat of priorityStats) {
      priorityResult[stat.priority] = parseInt(stat.count);
    }

    const assigneeStats = await Task.findAll({
      attributes: [
        'assignee_id',
        [sequelize.fn('COUNT', sequelize.col('id')), 'count']
      ],
      where: {
        project_id: projectId,
        assignee_id: { [Op.ne]: null },
        deleted_at: null
      },
      group: ['assignee_id'],
      raw: true
    });

    const finalResult = {
      byStatus: result,
      byPriority: priorityResult,
      byAssignee: assigneeStats.reduce((acc, s) => {
        if (s.assignee_id) {
          acc[s.assignee_id] = parseInt(s.count);
        }
        return acc;
      }, {}),
      total: Object.values(result).reduce((a, b) => a + b, 0),
      calculatedAt: new Date()
    };

    await globalCache.set(cacheKey, finalResult, { localTTL: 60, redisTTL: 300 });
    timer.end();

    return finalResult;
  }

  static async getOverdueTasks(projectId, options = {}) {
    const { limit = 100, cursor } = options;

    const now = new Date();

    const where = {
      project_id: projectId,
      deleted_at: null,
      status: { [Op.notIn]: ['completed', 'cancelled'] },
      due_date: { [Op.lt]: now }
    };

    let cursorInfo = null;
    if (cursor) {
      try {
        cursorInfo = this.parseCursor(cursor, 'due_date');
      } catch (e) {}
    }

    if (cursorInfo) {
      where[Op.and] = where[Op.and] || [];
      where[Op.and].push({
        [Op.or]: [
          { due_date: { [Op.lt]: cursorInfo.value } },
          {
            due_date: cursorInfo.value,
            id: { [Op.lt]: cursorInfo.id }
          }
        ]
      });
    }

    const tasks = await Task.findAll({
      where,
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name'] }
      ],
      limit: limit + 1,
      order: [
        ['due_date', 'ASC'],
        ['id', 'ASC']
      ]
    });

    const hasMore = tasks.length > limit;
    const actualTasks = hasMore ? tasks.slice(0, limit) : tasks;

    let nextCursor = null;
    if (hasMore && actualTasks.length > 0) {
      const lastTask = actualTasks[actualTasks.length - 1];
      nextCursor = this.encodeCursor({
        value: lastTask.due_date,
        id: lastTask.id
      });
    }

    return {
      tasks: actualTasks.map(t => this.formatTask(t)),
      nextCursor,
      hasMore,
      count: actualTasks.length
    };
  }

  static async getHighPriorityTasks(projectId, userId) {
    const cacheKey = `high_priority:${projectId}:${userId}`;

    const cached = globalCache.localCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const tasks = await Task.findAll({
      where: {
        project_id: projectId,
        deleted_at: null,
        priority: { [Op.in]: ['high', 'urgent'] },
        status: { [Op.notIn]: ['completed', 'cancelled'] }
      },
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name'] }
      ],
      order: [
        ['priority', 'DESC'],
        ['due_date', 'ASC']
      ],
      limit: 50
    });

    const result = tasks.map(t => this.formatTask(t));
    globalCache.localCache.set(cacheKey, result, 60);

    return result;
  }

  static async invalidateTaskCaches(projectId) {
    await globalCache.del(`task_stats:${projectId}`);

    const keys = globalCache.localCache.keys();
    const patterns = [
      `task_count:.*:${projectId}:`,
      `high_priority:${projectId}:`
    ];

    for (const key of keys) {
      for (const pattern of patterns) {
        if (new RegExp(pattern).test(key)) {
          globalCache.localCache.del(key);
        }
      }
    }

    logger.debug(`[TaskQueryV2] Caches invalidated for project ${projectId}`);
  }

  static parseCursor(cursor, sortField) {
    try {
      const decoded = Buffer.from(cursor, 'base64').toString('utf8');
      const parsed = JSON.parse(decoded);
      return {
        value: parsed.value,
        id: parsed.id
      };
    } catch (e) {
      throw new Error('Invalid cursor format');
    }
  }

  static encodeCursor(data) {
    const json = JSON.stringify({
      value: data.value,
      id: data.id
    });
    return Buffer.from(json).toString('base64');
  }

  static formatTask(task) {
    return {
      id: task.id,
      title: task.title,
      description: task.description,
      status: task.status,
      priority: task.priority,
      progress: task.progress || 0,
      start_date: task.start_date,
      due_date: task.due_date,
      completed_date: task.completed_date,
      estimated_hours: task.estimated_hours,
      actual_hours: task.actual_hours,
      tags: task.tags || [],
      project_id: task.project_id,
      creator_id: task.creator_id,
      assignee_id: task.assignee_id,
      parent_id: task.parent_id,
      created_at: task.created_at,
      updated_at: task.updated_at,
      creator: task.creator ? {
        id: task.creator.id,
        name: task.creator.name,
        email: task.creator.email
      } : null,
      assignee: task.assignee ? {
        id: task.assignee.id,
        name: task.assignee.name,
        email: task.assignee.email
      } : null,
      project: task.project ? {
        id: task.project.id,
        name: task.project.name
      } : null
    };
  }

  static async testCursorPerformance(projectId, batchSize = 1000) {
    logger.info(`[TaskQueryV2] Testing cursor performance for project ${projectId}`);

    const timer1 = globalMonitor.createTimer('cursor_pagination_test');
    const result1 = await this.getTasksByCursor(1, {
      projectId,
      limit: batchSize,
      sortBy: 'created_at',
      sortOrder: 'DESC'
    });
    const cursorTime = timer1.end();

    logger.info(`[TaskQueryV2] Cursor pagination: ${cursorTime.toFixed(2)}ms for ${result1.tasks.length} tasks`);

    return {
      cursorTime: cursorTime,
      tasksRetrieved: result1.tasks.length,
      hasNextCursor: !!result1.nextCursor
    };
  }
}

module.exports = TaskQueryServiceV2;
