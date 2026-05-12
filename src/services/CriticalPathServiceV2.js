const {
  Task,
  TaskDependency,
  CriticalPathCache
} = require('../models');
const logger = require('../utils/logger');
const { globalCache } = require('../utils/MultiLevelCache');
const { globalMonitor } = require('../utils/PerformanceMonitor');
const UnionFind = require('../utils/UnionFind');
const { publishNotification } = require('../config/rabbitmq');
const AppError = require('../middleware/errorHandler').AppError;

const DEPENDENCY_TYPES = {
  FS: 'finish_to_start',
  SS: 'start_to_start',
  FF: 'finish_to_finish',
  SF: 'start_to_finish'
};

class CriticalPathServiceV2 {
  constructor() {
    this.ufInstances = new Map();
    this.dependencyGraphs = new Map();
  }

  static async detectCyclicDependencies(projectId, newTaskId, newDependsOnId) {
    const timer = globalMonitor.createTimer('uf_cycle_detect');

    try {
      const uf = await this.getUnionFindForProject(projectId);

      if (uf.connected(newTaskId, newDependsOnId)) {
        timer.end();
        logger.warn(`[CriticalPathV2] Cycle detected: ${newTaskId} -> ${newDependsOnId}`);
        return {
          hasCycle: true,
          message: `检测到循环依赖: 任务 ${newDependsOnId} 已经可以到达任务 ${newTaskId}`
        };
      }

      timer.end();
      return { hasCycle: false };
    } catch (error) {
      timer.end();
      logger.error('[CriticalPathV2] Cycle detection failed:', error.message);
      throw error;
    }
  }

  static async getUnionFindForProject(projectId) {
    const cacheKey = `uf_graph:${projectId}`;
    let cachedUf = globalCache.localCache.get(cacheKey);

    if (cachedUf) {
      return cachedUf;
    }

    const timer = globalMonitor.createTimer('uf_build_graph');
    const uf = new UnionFind();

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      attributes: ['id']
    });

    for (const task of tasks) {
      uf.makeSet(task.id);
    }

    const deps = await TaskDependency.findAll({
      where: {
        task_id: { [require('sequelize').Op.in]: tasks.map(t => t.id) }
      }
    });

    for (const dep of deps) {
      uf.union(dep.depends_on_task_id, dep.task_id);
    }

    globalCache.localCache.set(cacheKey, uf, 300);
    timer.end();

    logger.debug(`[CriticalPathV2] UnionFind graph built for project ${projectId}: ${tasks.length} tasks, ${deps.length} dependencies`);
    return uf;
  }

  static async invalidateUnionFindCache(projectId) {
    const cacheKey = `uf_graph:${projectId}`;
    globalCache.localCache.del(cacheKey);
    logger.debug(`[CriticalPathV2] UnionFind cache invalidated for project ${projectId}`);
  }

  static async getDependencyGraph(projectId) {
    const cacheKey = `dep_graph:${projectId}`;
    const cached = await globalCache.get(cacheKey);

    if (cached) {
      return {
        taskMap: new Map(cached.taskMap),
        dependencies: new Map(cached.dependencies),
        dependents: new Map(cached.dependents)
      };
    }

    const timer = globalMonitor.createTimer('cp_build_graph');

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      attributes: ['id', 'title', 'status', 'start_date', 'due_date', 'estimated_hours', 'actual_hours', 'progress']
    });

    const taskMap = new Map();
    const dependencies = new Map();
    const dependents = new Map();

    for (const task of tasks) {
      const duration = this.calculateTaskDuration(task);
      taskMap.set(task.id, {
        id: task.id,
        title: task.title,
        status: task.status,
        duration,
        progress: task.progress || 0,
        ES: 0,
        EF: duration,
        LS: Infinity,
        LF: Infinity,
        slack: 0
      });

      dependencies.set(task.id, []);
      dependents.set(task.id, []);
    }

    const deps = await TaskDependency.findAll({
      where: {
        task_id: { [require('sequelize').Op.in]: tasks.map(t => t.id) }
      }
    });

    for (const dep of deps) {
      if (!taskMap.has(dep.task_id) || !taskMap.has(dep.depends_on_task_id)) continue;

      dependencies.get(dep.task_id).push({
        id: dep.depends_on_task_id,
        type: dep.dependency_type,
        lagDays: dep.lag_days || 0
      });
      dependents.get(dep.depends_on_task_id).push(dep.task_id);
    }

    const graphData = {
      taskMap: Array.from(taskMap.entries()),
      dependencies: Array.from(dependencies.entries()),
      dependents: Array.from(dependents.entries())
    };

    await globalCache.set(cacheKey, graphData, { localTTL: 60, redisTTL: 600 });
    timer.end();

    logger.debug(`[CriticalPathV2] Dependency graph built for project ${projectId}: ${tasks.length} tasks`);

    return { taskMap, dependencies, dependents };
  }

  static calculateTaskDuration(task) {
    if (task.estimated_hours) {
      return Math.max(1, Math.ceil(task.estimated_hours / 8));
    }
    if (task.start_date && task.due_date) {
      const start = new Date(task.start_date);
      const end = new Date(task.due_date);
      return Math.max(1, Math.ceil((end - start) / (1000 * 60 * 60 * 24)));
    }
    return 1;
  }

  static async calculateCriticalPath(projectId, options = {}) {
    const { forceRecalculate = false, useCache = true } = options;

    if (useCache && !forceRecalculate) {
      const cached = await this.getCachedResult(projectId);
      if (cached) {
        return { ...cached, fromCache: true };
      }
    }

    const timer = globalMonitor.createTimer('cp_calculate');
    const { taskMap, dependencies, dependents } = await this.getDependencyGraph(projectId);

    if (taskMap.size === 0) {
      timer.end();
      return {
        criticalPath: [],
        totalDuration: 0,
        tasks: [],
        calculatedAt: new Date(),
        method: 'empty'
      };
    }

    this.calculateForwardPass(taskMap, dependencies);
    this.calculateBackwardPass(taskMap, dependencies, dependents);

    const criticalTasks = [];
    const taskDetails = [];

    for (const [taskId, task] of taskMap) {
      task.slack = task.LS - task.ES;
      const isCritical = task.slack <= 0 && task.status !== 'completed' && task.status !== 'cancelled';

      taskDetails.push({
        id: task.id,
        title: task.title,
        status: task.status,
        ES: task.ES,
        EF: task.EF,
        LS: task.LS,
        LF: task.LF,
        slack: task.slack,
        isCritical,
        duration: task.duration
      });

      if (isCritical) {
        criticalTasks.push(taskId);
      }
    }

    const sortedCritical = this.topologicalSort(criticalTasks, dependencies);
    const maxEF = Math.max(...taskDetails.map(t => t.EF));

    const result = {
      criticalPath: sortedCritical,
      totalDuration: maxEF,
      tasks: taskDetails.sort((a, b) => a.ES - b.ES),
      calculatedAt: new Date(),
      method: 'full'
    };

    await this.cacheResult(projectId, result);
    timer.end();

    logger.info(`[CriticalPathV2] Critical path calculated for project ${projectId}: ${sortedCritical.length} critical tasks, duration: ${maxEF} days`);
    return result;
  }

  static async calculateIncremental(projectId, changedTaskIds, options = {}) {
    const timer = globalMonitor.createTimer('cp_incremental');

    try {
      const { taskMap, dependencies, dependents } = await this.getDependencyGraph(projectId);

      const affectedSet = this.findAffectedSubgraph(changedTaskIds, dependencies, dependents);

      logger.debug(`[CriticalPathV2] Incremental recalculation: ${changedTaskIds.length} changed, ${affectedSet.size} affected`);

      const affectedTaskMap = new Map();
      for (const id of affectedSet) {
        const task = taskMap.get(id);
        if (task) {
          affectedTaskMap.set(id, { ...task });
        }
      }

      const prevTaskMap = new Map();
      const prevDeps = new Map();
      const prevDependents = new Map();

      for (const id of affectedSet) {
        prevTaskMap.set(id, { ...taskMap.get(id) });
        const deps = dependencies.get(id) || [];
        prevDeps.set(id, deps.filter(d => affectedSet.has(d.id)));

        const depsList = dependents.get(id) || [];
        prevDependents.set(id, depsList.filter(d => affectedSet.has(d)));
      }

      this.calculateForwardPass(affectedTaskMap, prevDeps);
      this.calculateBackwardPass(affectedTaskMap, prevDeps, prevDependents);

      for (const [taskId, task] of affectedTaskMap) {
        const original = taskMap.get(taskId);
        if (original) {
          original.ES = task.ES;
          original.EF = task.EF;
          original.LS = task.LS;
          original.LF = task.LF;
          original.slack = task.LS - task.ES;
        }
      }

      const criticalTasks = [];
      for (const [taskId, task] of taskMap) {
        const isCritical = task.slack <= 0 && task.status !== 'completed' && task.status !== 'cancelled';
        if (isCritical) criticalTasks.push(taskId);
      }

      const sortedCritical = this.topologicalSort(criticalTasks, dependencies);
      const maxEF = Math.max(...Array.from(taskMap.values()).map(t => t.EF));

      const taskDetails = Array.from(taskMap.values()).map(t => ({
        id: t.id,
        title: t.title,
        status: t.status,
        ES: t.ES,
        EF: t.EF,
        LS: t.LS,
        LF: t.LF,
        slack: t.slack,
        isCritical: t.slack <= 0 && t.status !== 'completed' && t.status !== 'cancelled',
        duration: t.duration
      }));

      const result = {
        criticalPath: sortedCritical,
        totalDuration: maxEF,
        tasks: taskDetails.sort((a, b) => a.ES - b.ES),
        calculatedAt: new Date(),
        method: 'incremental',
        affectedCount: affectedSet.size,
        changedCount: changedTaskIds.length
      };

      await this.cacheResult(projectId, result);
      timer.end();

      logger.info(`[CriticalPathV2] Incremental calculation done: ${affectedSet.size} tasks recalculated`);
      return result;
    } catch (error) {
      timer.end();
      logger.warn('[CriticalPathV2] Incremental calculation failed, falling back to full:', error.message);
      return this.calculateCriticalPath(projectId, { forceRecalculate: true });
    }
  }

  static findAffectedSubgraph(changedTaskIds, dependencies, dependents) {
    const affected = new Set(changedTaskIds);

    const bfsForward = new Set(changedTaskIds);
    const queue1 = [...changedTaskIds];

    while (queue1.length > 0) {
      const taskId = queue1.shift();
      const downstream = dependents.get(taskId) || [];

      for (const downstreamId of downstream) {
        if (!bfsForward.has(downstreamId)) {
          bfsForward.add(downstreamId);
          affected.add(downstreamId);
          queue1.push(downstreamId);
        }
      }
    }

    const queue2 = [...bfsForward];
    const bfsBackward = new Set(bfsForward);

    while (queue2.length > 0) {
      const taskId = queue2.shift();
      const deps = dependencies.get(taskId) || [];

      for (const dep of deps) {
        if (!bfsBackward.has(dep.id)) {
          bfsBackward.add(dep.id);
          affected.add(dep.id);
          queue2.push(dep.id);
        }
      }
    }

    return affected;
  }

  static calculateForwardPass(taskMap, dependencies) {
    const inDegree = new Map();
    const queue = [];

    for (const [taskId, task] of taskMap) {
      const deps = dependencies.get(taskId) || [];
      const validDeps = deps.filter(d => taskMap.has(d.id));
      inDegree.set(taskId, validDeps.length);

      if (validDeps.length === 0) {
        task.ES = 0;
        task.EF = task.duration;
        queue.push(taskId);
      }
    }

    while (queue.length > 0) {
      const taskId = queue.shift();
      const task = taskMap.get(taskId);

      for (const [otherId, other] of taskMap) {
        if (otherId === taskId) continue;

        const otherDeps = dependencies.get(otherId) || [];
        const depOnCurrent = otherDeps.find(d => d.id === taskId);

        if (!depOnCurrent) continue;

        let shouldUpdate = false;

        switch (depOnCurrent.type) {
          case DEPENDENCY_TYPES.FS:
            const newES = task.EF + depOnCurrent.lagDays;
            if (newES > other.ES) {
              other.ES = newES;
              shouldUpdate = true;
            }
            break;

          case DEPENDENCY_TYPES.SS:
            const newESS = task.ES + depOnCurrent.lagDays;
            if (newESS > other.ES) {
              other.ES = newESS;
              shouldUpdate = true;
            }
            break;

          case DEPENDENCY_TYPES.FF:
            const newEFF = task.EF + depOnCurrent.lagDays;
            if (newEFF > other.EF) {
              other.EF = newEFF;
              shouldUpdate = true;
            }
            break;

          case DEPENDENCY_TYPES.SF:
            const newESF = task.ES + other.duration + depOnCurrent.lagDays;
            if (newESF > other.EF) {
              other.EF = newESF;
              other.ES = other.EF - other.duration;
              shouldUpdate = true;
            }
            break;
        }

        if (shouldUpdate) {
          queue.push(otherId);
        }
      }
    }
  }

  static calculateBackwardPass(taskMap, dependencies, dependents) {
    const maxEF = Math.max(...Array.from(taskMap.values()).map(t => t.EF));

    const outDegree = new Map();
    const queue = [];

    for (const [taskId, task] of taskMap) {
      const downstream = dependents.get(taskId) || [];
      const validDownstream = downstream.filter(d => taskMap.has(d));
      outDegree.set(taskId, validDownstream.length);

      if (validDownstream.length === 0) {
        task.LF = maxEF;
        task.LS = task.LF - task.duration;
        queue.push(taskId);
      }
    }

    while (queue.length > 0) {
      const taskId = queue.shift();
      const task = taskMap.get(taskId);

      const deps = dependencies.get(taskId) || [];
      for (const dep of deps) {
        const depTask = taskMap.get(dep.id);
        if (!depTask) continue;

        let shouldUpdate = false;

        switch (dep.type) {
          case DEPENDENCY_TYPES.FS:
            const newLF = task.LS - dep.lagDays;
            if (newLF < depTask.LF) {
              depTask.LF = newLF;
              depTask.LS = depTask.LF - depTask.duration;
              shouldUpdate = true;
            }
            break;

          case DEPENDENCY_TYPES.SS:
            const newLSS = task.LS - dep.lagDays;
            if (newLSS < depTask.LS) {
              depTask.LS = newLSS;
              depTask.LF = depTask.LS + depTask.duration;
              shouldUpdate = true;
            }
            break;

          case DEPENDENCY_TYPES.FF:
            const newLFF = task.LF - dep.lagDays;
            if (newLFF < depTask.LF) {
              depTask.LF = newLFF;
              depTask.LS = depTask.LF - depTask.duration;
              shouldUpdate = true;
            }
            break;

          case DEPENDENCY_TYPES.SF:
            const newLSF = task.LF - depTask.duration - dep.lagDays;
            if (newLSF < depTask.LS) {
              depTask.LS = newLSF;
              depTask.LF = depTask.LS + depTask.duration;
              shouldUpdate = true;
            }
            break;
        }

        if (shouldUpdate) {
          queue.push(dep.id);
        }
      }
    }
  }

  static topologicalSort(taskIds, dependencies) {
    if (taskIds.length <= 1) return [...taskIds];

    const result = [];
    const taskSet = new Set(taskIds);
    const inDegree = new Map();
    const queue = [];

    for (const taskId of taskIds) {
      const deps = dependencies.get(taskId) || [];
      const validDeps = deps.filter(d => taskSet.has(d.id));
      inDegree.set(taskId, validDeps.length);

      if (validDeps.length === 0) {
        queue.push(taskId);
      }
    }

    while (queue.length > 0) {
      const taskId = queue.shift();
      result.push(taskId);

      for (const otherId of taskIds) {
        if (otherId === taskId) continue;

        const otherDeps = dependencies.get(otherId) || [];
        if (otherDeps.find(d => d.id === taskId)) {
          inDegree.set(otherId, (inDegree.get(otherId) || 0) - 1);
          if (inDegree.get(otherId) === 0) {
            queue.push(otherId);
          }
        }
      }
    }

    return result.length > 0 ? result : [...taskIds];
  }

  static async getCachedResult(projectId) {
    const cacheKey = `critical_path:${projectId}`;

    const cached = await globalCache.get(cacheKey);
    if (cached) {
      return cached;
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
        calculatedAt: dbCached.calculated_at
      };

      await globalCache.set(cacheKey, result);
      return result;
    }

    return null;
  }

  static async cacheResult(projectId, result) {
    const cacheKey = `critical_path:${projectId}`;
    const graphKey = `dep_graph:${projectId}`;

    await globalCache.set(cacheKey, result, { localTTL: 60, redisTTL: 600 });

    await CriticalPathCache.upsert({
      project_id: projectId,
      critical_tasks: result.criticalPath,
      total_duration: result.totalDuration,
      expires_at: new Date(Date.now() + 3600 * 1000)
    });
  }

  static async invalidateCaches(projectId) {
    const cacheKey = `critical_path:${projectId}`;
    const graphKey = `dep_graph:${projectId}`;
    const ufKey = `uf_graph:${projectId}`;

    await globalCache.del(cacheKey);
    await globalCache.del(graphKey);
    globalCache.localCache.del(ufKey);

    await CriticalPathCache.destroy({
      where: { project_id: projectId }
    });

    logger.debug(`[CriticalPathV2] All caches invalidated for project ${projectId}`);
  }

  static async addTaskDependency(taskId, dependsOnTaskId, dependencyType, lagDays = 0, userId) {
    const task = await Task.findByPk(taskId);
    if (!task) throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);

    const dependsOnTask = await Task.findByPk(dependsOnTaskId);
    if (!dependsOnTask) throw new AppError('DEPENDENCY_TASK_NOT_FOUND', '依赖任务不存在', 404);

    if (task.project_id !== dependsOnTask.project_id) {
      throw new AppError('INVALID_DEPENDENCY', '只能添加同一项目内的任务依赖', 400);
    }

    if (taskId === dependsOnTaskId) {
      throw new AppError('SELF_DEPENDENCY', '任务不能依赖自身', 400);
    }

    const existing = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId }
    });
    if (existing) throw new AppError('DEPENDENCY_EXISTS', '依赖关系已存在', 409);

    const cycleCheck = await this.detectCyclicDependencies(
      task.project_id, taskId, dependsOnTaskId
    );

    if (cycleCheck.hasCycle) {
      throw new AppError('CYCLIC_DEPENDENCY', cycleCheck.message, 400);
    }

    const dependency = await TaskDependency.create({
      task_id: taskId,
      depends_on_task_id: dependsOnTaskId,
      dependency_type: dependencyType,
      lag_days: lagDays
    });

    await this.invalidateUnionFindCache(task.project_id);

    const result = await this.calculateIncremental(task.project_id, [taskId, dependsOnTaskId]);

    return { dependency, result };
  }

  static async removeTaskDependency(taskId, dependsOnTaskId, userId) {
    const dependency = await TaskDependency.findOne({
      where: { task_id: taskId, depends_on_task_id: dependsOnTaskId }
    });

    if (!dependency) {
      throw new AppError('DEPENDENCY_NOT_FOUND', '依赖关系不存在', 404);
    }

    const task = await Task.findByPk(taskId);
    await dependency.destroy();

    await this.invalidateUnionFindCache(task.project_id);
    const result = await this.calculateIncremental(task.project_id, [taskId, dependsOnTaskId]);

    return { success: true, result };
  }
}

module.exports = CriticalPathServiceV2;
