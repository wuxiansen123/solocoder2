const { Project, Task, ProjectMember, User, WorkflowConfig } = require('../models');
const logger = require('../utils/logger');
const { globalCache } = require('../utils/MultiLevelCache');
const WorkflowStateMachineCache = require('./WorkflowStateMachineCache');

class PreloadService {
  static async preloadUserDashboard(userId, organizationId) {
    logger.info(`[PreloadService] Preloading dashboard for user ${userId}`);

    try {
      const projects = await this.getUserProjects(userId, organizationId);
      const recentTasks = await this.getRecentTasks(userId, organizationId);
      const stats = await this.getUserStats(userId, organizationId);

      const preloadData = {
        projects,
        recentTasks,
        stats,
        preloadedAt: new Date()
      };

      const cacheKey = `dashboard:${organizationId}:${userId}`;
      await globalCache.set(cacheKey, preloadData, {
        localTTL: 60,
        redisTTL: 300
      });

      logger.info(`[PreloadService] Dashboard preloaded for user ${userId}: ${projects.length} projects`);
      return preloadData;

    } catch (error) {
      logger.error(`[PreloadService] Failed to preload for user ${userId}:`, error.message);
      throw error;
    }
  }

  static async getUserProjects(userId, organizationId) {
    const { Op } = require('sequelize');

    const projectMembers = await ProjectMember.findAll({
      where: { user_id: userId },
      attributes: ['project_id', 'role']
    });

    const projectIds = projectMembers.map(pm => pm.project_id);

    if (projectIds.length === 0) {
      return [];
    }

    const projects = await Project.findAll({
      where: {
        id: { [Op.in]: projectIds },
        organization_id: organizationId,
        deleted_at: null
      },
      order: [['updated_at', 'DESC']],
      limit: 10
    });

    return projects.map(p => ({
      id: p.id,
      name: p.name,
      status: p.status,
      progress: p.progress,
      start_date: p.start_date,
      end_date: p.end_date
    }));
  }

  static async getRecentTasks(userId, organizationId) {
    const { Op } = require('sequelize');

    const projectMembers = await ProjectMember.findAll({
      where: { user_id: userId },
      attributes: ['project_id']
    });

    const projectIds = projectMembers.map(pm => pm.project_id);

    if (projectIds.length === 0) {
      return [];
    }

    const tasks = await Task.findAll({
      where: {
        project_id: { [Op.in]: projectIds },
        status: { [Op.notIn]: ['completed', 'cancelled'] },
        deleted_at: null
      },
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name'] }
      ],
      order: [
        ['priority', 'DESC'],
        ['due_date', 'ASC']
      ],
      limit: 20
    });

    return tasks.map(t => ({
      id: t.id,
      title: t.title,
      status: t.status,
      priority: t.priority,
      progress: t.progress,
      due_date: t.due_date,
      assignee: t.assignee?.name
    }));
  }

  static async getUserStats(userId, organizationId) {
    const { Op } = require('sequelize');

    const projectMembers = await ProjectMember.findAll({
      where: { user_id: userId },
      attributes: ['project_id']
    });

    const projectIds = projectMembers.map(pm => pm.project_id);

    if (projectIds.length === 0) {
      return {
        totalProjects: 0,
        totalTasks: 0,
        pendingTasks: 0,
        overdueTasks: 0
      };
    }

    const now = new Date();

    const [totalTasks, pendingTasks, overdueTasks] = await Promise.all([
      Task.count({
        where: {
          project_id: { [Op.in]: projectIds },
          assignee_id: userId,
          deleted_at: null
        }
      }),
      Task.count({
        where: {
          project_id: { [Op.in]: projectIds },
          assignee_id: userId,
          status: { [Op.notIn]: ['completed', 'cancelled'] },
          deleted_at: null
        }
      }),
      Task.count({
        where: {
          project_id: { [Op.in]: projectIds },
          assignee_id: userId,
          status: { [Op.notIn]: ['completed', 'cancelled'] },
          due_date: { [Op.lt]: now },
          deleted_at: null
        }
      })
    ]);

    return {
      totalProjects: projectIds.length,
      totalTasks,
      pendingTasks,
      overdueTasks
    };
  }

  static async preloadOrganizationWorkflows(organizationId) {
    logger.info(`[PreloadService] Preloading workflows for organization ${organizationId}`);

    try {
      const configs = await WorkflowConfig.findAll({
        where: {
          organization_id: organizationId,
          is_active: true,
          deleted_at: null
        },
        attributes: ['project_type']
      });

      const projectTypes = [...new Set(configs.map(c => c.project_type || 'default'))];
      projectTypes.push('default');

      const results = await WorkflowStateMachineCache.preloadForOrganization(
        organizationId,
        projectTypes
      );

      const loadedCount = results.filter(r => r.success).length;
      logger.info(`[PreloadService] Preloaded ${loadedCount}/${results.length} workflows for org ${organizationId}`);

      return results;

    } catch (error) {
      logger.error(`[PreloadService] Failed to preload workflows:`, error.message);
      throw error;
    }
  }

  static async preloadProjectData(projectId) {
    logger.info(`[PreloadService] Preloading project ${projectId}`);

    try {
      const { Op } = require('sequelize');

      const [project, taskStats, members] = await Promise.all([
        Project.findByPk(projectId, {
          attributes: ['id', 'name', 'status', 'progress', 'start_date', 'end_date']
        }),
        Task.findAll({
          attributes: [
            'status',
            [require('sequelize').fn('COUNT', require('sequelize').col('id')), 'count']
          ],
          where: { project_id: projectId, deleted_at: null },
          group: ['status']
        }),
        ProjectMember.findAll({
          where: { project_id: projectId },
          include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
        })
      ]);

      const stats = {};
      for (const stat of taskStats) {
        stats[stat.status] = parseInt(stat.get('count'));
      }

      const preloadData = {
        project: {
          id: project.id,
          name: project.name,
          status: project.status,
          progress: project.progress,
          start_date: project.start_date,
          end_date: project.end_date
        },
        taskStats: stats,
        totalTasks: Object.values(stats).reduce((a, b) => a + b, 0),
        members: members.map(m => ({
          id: m.user_id,
          name: m.user?.name,
          role: m.role
        })),
        preloadedAt: new Date()
      };

      const cacheKey = `project_overview:${projectId}`;
      await globalCache.set(cacheKey, preloadData, {
        localTTL: 120,
        redisTTL: 600
      });

      logger.info(`[PreloadService] Project ${projectId} preloaded successfully`);
      return preloadData;

    } catch (error) {
      logger.error(`[PreloadService] Failed to preload project ${projectId}:`, error.message);
      throw error;
    }
  }

  static async batchPreloadProjects(projectIds) {
    logger.info(`[PreloadService] Batch preloading ${projectIds.length} projects`);

    const results = [];
    for (const projectId of projectIds) {
      try {
        await this.preloadProjectData(projectId);
        results.push({ projectId, success: true });
      } catch (error) {
        results.push({ projectId, success: false, error: error.message });
      }
    }

    return results;
  }

  static async preloadOnLogin(userId, organizationId) {
    logger.info(`[PreloadService] On-login preload for user ${userId}`);

    try {
      const [dashboard] = await Promise.all([
        this.preloadUserDashboard(userId, organizationId),
        this.preloadOrganizationWorkflows(organizationId)
      ]);

      const projectIds = dashboard.projects.map(p => p.id);
      if (projectIds.length > 0) {
        await this.batchPreloadProjects(projectIds.slice(0, 5));
      }

      logger.info(`[PreloadService] On-login preload completed for user ${userId}`);

      return {
        dashboard,
        projectsPreloaded: Math.min(projectIds.length, 5)
      };

    } catch (error) {
      logger.error(`[PreloadService] On-login preload failed for user ${userId}:`, error.message);
      throw error;
    }
  }

  static schedulePeriodicPreload() {
    logger.info('[PreloadService] Periodic preload scheduler started');

    setInterval(async () => {
      try {
        const users = await User.findAll({
          where: { last_login: { [require('sequelize').Op.gt]: new Date(Date.now() - 24 * 60 * 60 * 1000) } },
          attributes: ['id', 'organization_id']
        });

        logger.info(`[PreloadService] Periodic preload for ${users.length} active users`);

        for (const user of users) {
          try {
            await this.preloadUserDashboard(user.id, user.organization_id);
          } catch (e) {
            logger.warn(`[PreloadService] Failed to preload user ${user.id}:`, e.message);
          }
        }

      } catch (error) {
        logger.error('[PreloadService] Periodic preload failed:', error.message);
      }
    }, 30 * 60 * 1000);
  }

  static getPreloadStats() {
    const keys = globalCache.localCache.keys();

    const preloadKeys = keys.filter(k =>
      k.startsWith('dashboard:') ||
      k.startsWith('wf_sm:') ||
      k.startsWith('project_overview:')
    );

    return {
      totalPreloaded: preloadKeys.length,
      categories: {
        dashboards: preloadKeys.filter(k => k.startsWith('dashboard:')).length,
        workflows: preloadKeys.filter(k => k.startsWith('wf_sm:')).length,
        projectOverviews: preloadKeys.filter(k => k.startsWith('project_overview:')).length
      },
      keys: preloadKeys.slice(0, 10)
    };
  }
}

module.exports = PreloadService;
