const {
  Task,
  TaskDependency,
  ProjectMember,
  CriticalPathCache,
  DependencyNotification,
  User
} = require('../models');
const logger = require('../utils/logger');
const { cacheClient } = require('../config/redis');
const { publishNotification, publishActivity } = require('../config/rabbitmq');
const AppError = require('../middleware/errorHandler').AppError;

const CACHE_TTL = 3600;
const DEPENDENCY_TYPES = {
  FINISH_TO_START: 'finish_to_start',
  START_TO_START: 'start_to_start',
  FINISH_TO_FINISH: 'finish_to_finish',
  START_TO_FINISH: 'start_to_finish'
};

class CriticalPathService {
  static async detectCyclicDependencies(projectId, newTaskId, newDependsOnId) {
    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null }
    });

    const taskMap = new Map();
    tasks.forEach(task => {
      taskMap.set(task.id, {
        id: task.id,
        dependencies: []
      });
    });

    const existingDeps = await TaskDependency.findAll({
      where: {
        task_id: {
          [require('sequelize').Op.in]: tasks.map(t => t.id)
        }
      }
    });

    existingDeps.forEach(dep => {
      const task = taskMap.get(dep.task_id);
      if (task) {
        task.dependencies.push(dep.depends_on_task_id);
      }
    });

    const targetTask = taskMap.get(newTaskId);
    if (targetTask) {
      targetTask.dependencies.push(newDependsOnId);
    }

    const visited = new Set();
    const recStack = new Set();

    const dfs = (taskId, path = []) => {
      visited.add(taskId);
      recStack.add(taskId);

      const task = taskMap.get(taskId);
      if (!task) return null;

      for (const depId of task.dependencies) {
        const newPath = [...path, depId];
        
        if (!visited.has(depId)) {
          const result = dfs(depId, newPath);
          if (result) return result;
        } else if (recStack.has(depId)) {
          return {
            hasCycle: true,
            cycle: [...path.slice(path.indexOf(depId)), depId]
          };
        }
      }

      recStack.delete(taskId);
      return null;
    };

    const result = dfs(newTaskId, [newTaskId]);
    return result || { hasCycle: false, cycle: [] };
  }

  static async calculateCriticalPath(projectId, options = {}) {
    const { forceRecalculate = false, userId } = options;

    if (!forceRecalculate) {
      const cached = await this.getCachedCriticalPath(projectId);
      if (cached) {
        return cached;
      }
    }

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      include: [
        {
          model: TaskDependency,
          as: 'dependencies',
          include: [{ model: Task, as: 'depends_on' }]
        },
        { model: User, as: 'assignee' }
      ]
    });

    if (tasks.length === 0) {
      return {
        criticalPath: [],
        totalDuration: 0,
        tasks: [],
        calculatedAt: new Date()
      };
    }

    const taskMap = new Map();
    const dependencies = new Map();
    const dependents = new Map();

    for (const task of tasks) {
      const duration = this.calculateTaskDuration(task);
      
      taskMap.set(task.id, {
        id: task.id,
        title: task.title,
        status: task.status,
        startDate: task.start_date ? new Date(task.start_date) : null,
        dueDate: task.due_date ? new Date(task.due_date) : null,
        duration,
        estimatedHours: task.estimated_hours,
        actualHours: task.actual_hours,
        progress: task.progress || 0,
        assignee: task.assignee ? {
          id: task.assignee.id,
          name: task.assignee.name
        } : null,
        ES: 0,
        EF: 0,
        LS: Infinity,
        LF: Infinity,
        slack: 0
      });

      dependencies.set(task.id, []);
      dependents.set(task.id, []);
    }

    const taskDeps = await TaskDependency.findAll({
      where: {
        task_id: {
          [require('sequelize').Op.in]: Array.from(taskMap.keys())
        }
      }
    });

    for (const dep of taskDeps) {
      if (!taskMap.has(dep.task_id) || !taskMap.has(dep.depends_on_task_id)) {
        continue;
      }
      
      dependencies.get(dep.task_id).push({
        id: dep.depends_on_task_id,
        type: dep.dependency_type,
        lagDays: dep.lag_days || 0
      });
      dependents.get(dep.depends_on_task_id).push(dep.task_id);
    }

    this.calculateForwardPass(taskMap, dependencies);
    this.calculateBackwardPass(taskMap, dependencies, dependents);

    const criticalTasks = [];
    const taskDetails = [];

    for (const [taskId, task] of taskMap) {
      task.slack = task.LS - task.ES;
      
      const isCritical = task.slack <= 0 && task.status !== 'completed' && task.status !== 'cancelled';
      
      taskDetails.push({
        ...task,
        isCritical
      });

      if (isCritical) {
        criticalTasks.push(taskId);
      }
    }

    const sortedCritical = await this.sortTasksByDependency(criticalTasks, dependencies, dependents);

    const endTasks = Array.from(taskMap.values()).filter(
      t => !dependents.get(t.id) || dependents.get(t.id).length === 0
    );
    
    const maxDuration = endTasks.length > 0 
      ? Math.max(...endTasks.map(t => t.EF))
      : Math.max(...taskDetails.map(t => t.EF));

    const startDate = taskDetails.length > 0 
      ? new Date(Math.min(...taskDetails.map(t => t.startDate || Date.now())))
      : null;
    
    const endDate = startDate ? new Date(startDate.getTime() + maxDuration * 24 * 60 * 60 * 1000) : null;

    const result = {
      criticalPath: sortedCritical,
      totalDuration: maxDuration,
      tasks: taskDetails.sort((a, b) => a.ES - b.ES),
      startDate,
      endDate,
      calculatedAt: new Date()
    };

    await this.cacheCriticalPath(projectId, result);

    return result;
  }

  static calculateTaskDuration(task) {
    if (task.estimated_hours) {
      return Math.ceil(task.estimated_hours / 8);
    }
    if (task.start_date && task.due_date) {
      const start = new Date(task.start_date);
      const end = new Date(task.due_date);
      const diff = Math.ceil((end - start) / (1000 * 60 * 60 * 24));
      return Math.max(diff, 1);
    }
    return 1;
  }

  static calculateForwardPass(taskMap, dependencies) {
    const visited = new Set();
    const queue = [];

    for (const [taskId, task] of taskMap) {
      const deps = dependencies.get(taskId) || [];
      if (deps.length === 0) {
        queue.push(taskId);
      }
    }

    while (queue.length > 0) {
      const taskId = queue.shift();
      if (visited.has(taskId)) continue;
      visited.add(taskId);

      const task = taskMap.get(taskId);
      const deps = dependencies.get(taskId) || [];

      if (deps.length === 0) {
        task.ES = task.startDate ? 0 : 0;
        task.EF = task.ES + task.duration;
      } else {
        let maxEF = 0;
        for (const dep of deps) {
          const depTask = taskMap.get(dep.id);
          if (!depTask) continue;

          let depEF;
          switch (dep.type) {
            case DEPENDENCY_TYPES.START_TO_START:
              depEF = depTask.ES + dep.lagDays;
              break;
            case DEPENDENCY_TYPES.FINISH_TO_FINISH:
              depEF = depTask.EF + dep.lagDays;
              task.EF = Math.max(task.EF, depEF);
              continue;
            case DEPENDENCY_TYPES.START_TO_FINISH:
              depEF = depTask.ES + task.duration + dep.lagDays;
              task.EF = Math.max(task.EF, depEF);
              task.ES = task.EF - task.duration;
              continue;
            case DEPENDENCY_TYPES.FINISH_TO_START:
            default:
              depEF = depTask.EF + dep.lagDays;
          }
          maxEF = Math.max(maxEF, depEF);
        }
        task.ES = maxEF;
        task.EF = task.ES + task.duration;
      }
    }
  }

  static calculateBackwardPass(taskMap, dependencies, dependents) {
    const visited = new Set();
    const queue = [];

    const maxEF = Math.max(...Array.from(taskMap.values()).map(t => t.EF));

    for (const [taskId, task] of taskMap) {
      const deps = dependents.get(taskId) || [];
      if (deps.length === 0) {
        task.LF = maxEF;
        task.LS = task.LF - task.duration;
        queue.push(taskId);
      }
    }

    while (queue.length > 0) {
      const taskId = queue.shift();
      if (visited.has(taskId)) continue;
      visited.add(taskId);

      const task = taskMap.get(taskId);
      const deps = dependencies.get(taskId) || [];

      for (const dep of deps) {
        const depTask = taskMap.get(dep.id);
        if (!depTask) continue;

        let newLF;
        switch (dep.type) {
          case DEPENDENCY_TYPES.START_TO_START:
            newLF = task.LS - dep.lagDays;
            depTask.LS = Math.min(depTask.LS, newLF);
            depTask.LF = depTask.LS + depTask.duration;
            break;
          case DEPENDENCY_TYPES.FINISH_TO_FINISH:
            newLF = task.LF - dep.lagDays;
            depTask.LF = Math.min(depTask.LF, newLF);
            depTask.LS = depTask.LF - depTask.duration;
            break;
          case DEPENDENCY_TYPES.START_TO_FINISH:
            newLF = task.LF - task.duration - dep.lagDays;
            depTask.LS = Math.min(depTask.LS, newLF);
            depTask.LF = depTask.LS + depTask.duration;
            break;
          case DEPENDENCY_TYPES.FINISH_TO_START:
          default:
            newLF = task.LS - dep.lagDays;
            depTask.LF = Math.min(depTask.LF, newLF);
            depTask.LS = depTask.LF - depTask.duration;
        }

        if (!visited.has(dep.id)) {
          queue.push(dep.id);
        }
      }
    }
  }

  static async sortTasksByDependency(taskIds, dependencies, dependents) {
    const result = [];
    const pending = new Set(taskIds);
    const temp = new Set();

    const visit = (taskId) => {
      if (temp.has(taskId)) {
        return;
      }
      if (!pending.has(taskId)) {
        return;
      }

      temp.add(taskId);

      const deps = dependencies.get(taskId) || [];
      for (const dep of deps) {
        if (pending.has(dep.id)) {
          visit(dep.id);
        }
      }

      temp.delete(taskId);
      pending.delete(taskId);
      result.push(taskId);
    };

    while (pending.size > 0) {
      const taskId = Array.from(pending)[0];
      visit(taskId);
    }

    return result;
  }

  static async getCachedCriticalPath(projectId) {
    try {
      if (!cacheClient) return null;
      
      const cached = await cacheClient.get(`critical_path:${projectId}`);
      if (cached) {
        return JSON.parse(cached);
      }

      const dbCached = await CriticalPathCache.findOne({
        where: { project_id: projectId },
        order: [['calculated_at', 'DESC']]
      });

      if (dbCached && dbCached.expires_at > new Date()) {
        const result = {
          criticalPath: dbCached.critical_tasks,
          totalDuration: dbCached.total_duration,
          startDate: dbCached.start_date,
          endDate: dbCached.end_date,
          calculatedAt: dbCached.calculated_at,
          fromCache: true
        };
        return result;
      }

      return null;
    } catch (error) {
      logger.warn('获取缓存关键路径失败:', error.message);
      return null;
    }
  }

  static async cacheCriticalPath(projectId, result) {
    try {
      if (cacheClient) {
        await cacheClient.set(
          `critical_path:${projectId}`,
          JSON.stringify(result),
          { EX: CACHE_TTL }
        );
      }

      await CriticalPathCache.create({
        project_id: projectId,
        critical_tasks: result.criticalPath,
        total_duration: result.totalDuration,
        start_date: result.startDate,
        end_date: result.endDate,
        expires_at: new Date(Date.now() + CACHE_TTL * 1000)
      });
    } catch (error) {
      logger.warn('缓存关键路径失败:', error.message);
    }
  }

  static async invalidateCriticalPathCache(projectId) {
    try {
      if (cacheClient) {
        await cacheClient.del(`critical_path:${projectId}`);
      }

      await CriticalPathCache.destroy({
        where: { project_id: projectId }
      });
    } catch (error) {
      logger.warn('清除关键路径缓存失败:', error.message);
    }
  }

  static async addTaskDependency(taskId, dependsOnTaskId, dependencyType, lagDays = 0, userId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const dependsOnTask = await Task.findByPk(dependsOnTaskId);
    if (!dependsOnTask) {
      throw new AppError('DEPENDENCY_TASK_NOT_FOUND', '依赖任务不存在', 404);
    }

    if (task.project_id !== dependsOnTask.project_id) {
      throw new AppError('INVALID_DEPENDENCY', '只能添加同一项目内的任务依赖', 400);
    }

    if (taskId === dependsOnTaskId) {
      throw new AppError('SELF_DEPENDENCY', '任务不能依赖自身', 400);
    }

    const existing = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId }
    });

    if (existing) {
      throw new AppError('DEPENDENCY_EXISTS', '依赖关系已存在', 409);
    }

    const cycleCheck = await this.detectCyclicDependencies(
      task.project_id,
      taskId,
      dependsOnTaskId
    );

    if (cycleCheck.hasCycle) {
      throw new AppError('CYCLIC_DEPENDENCY', `检测到循环依赖: ${cycleCheck.cycle.join(' -> ')}`, 400);
    }

    const dependency = await TaskDependency.create({
      task_id: taskId,
      depends_on_task_id: dependsOnTaskId,
      dependency_type: dependencyType,
      lag_days: lagDays
    });

    await this.invalidateCriticalPathCache(task.project_id);

    return dependency;
  }

  static async removeTaskDependency(taskId, dependsOnTaskId, userId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const dependency = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId }
    });

    if (!dependency) {
      throw new AppError('DEPENDENCY_NOT_FOUND', '依赖关系不存在', 404);
    }

    await dependency.destroy();

    await this.invalidateCriticalPathCache(task.project_id);

    return { success: true };
  }

  static async handleTaskDelay(taskId, userId) {
    const task = await Task.findByPk(taskId, {
      include: [
        { model: User, as: 'assignee' }
      ]
    });

    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const affectedTaskIds = await this.getDependentTasks(taskId);
    
    const notifications = [];
    
    for (const affectedTaskId of affectedTaskIds) {
      const affectedTask = await Task.findByPk(affectedTaskId, {
        include: [{ model: User, as: 'assignee' }]
      });

      if (affectedTask && affectedTask.assignee_id && affectedTask.assignee_id !== userId) {
        const notification = await DependencyNotification.create({
          triggering_task_id: taskId,
          affected_task_id: affectedTaskId,
          notification_type: 'delay',
          message: `任务 "${task.title}" 延期，可能影响您的任务 "${affectedTask.title}"`
        });

        publishNotification({
          type: 'dependency_delay',
          userId: affectedTask.assignee_id,
          title: '任务依赖预警',
          content: `任务 "${task.title}" 延期，可能影响您的任务 "${affectedTask.title}"`,
          data: {
            triggeringTaskId: taskId,
            affectedTaskId,
            triggeringTaskTitle: task.title
          }
        });

        notifications.push(notification);
      }
    }

    await this.invalidateCriticalPathCache(task.project_id);

    return { notifications };
  }

  static async getDependentTasks(taskId, visited = new Set()) {
    if (visited.has(taskId)) return [];
    visited.add(taskId);

    const dependents = await TaskDependency.findAll({
      where: { depends_on_task_id: taskId },
      attributes: ['task_id']
    });

    const results = dependents.map(d => d.task_id);

    for (const depId of results) {
      const subDeps = await this.getDependentTasks(depId, visited);
      results.push(...subDeps);
    }

    return [...new Set(results)];
  }

  static async getTaskCriticalPathInfo(taskId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const criticalPathData = await this.calculateCriticalPath(task.project_id);
    
    const taskInfo = criticalPathData.tasks.find(t => t.id === taskId);
    
    if (!taskInfo) {
      return null;
    }

    return {
      ...taskInfo,
      isOnCriticalPath: criticalPathData.criticalPath.includes(taskId),
      projectCriticalPath: criticalPathData.criticalPath,
      projectTotalDuration: criticalPathData.totalDuration
    };
  }
}

module.exports = CriticalPathService;
