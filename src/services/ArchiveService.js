const { Op } = require('sequelize');
const {
  Project,
  Task,
  ProjectArchive,
  TaskArchive,
  AuditLog,
  AuditLogArchive
} = require('../models');
const logger = require('../utils/logger');
const { globalMonitor } = require('../utils/PerformanceMonitor');

class ArchiveService {
  static async archiveOldProjects(options = {}) {
    const timer = globalMonitor.createTimer('archive_projects');

    const {
      archiveDays = 90,
      dryRun = false,
      batchSize = 100
    } = options;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - archiveDays);

    logger.info(`[ArchiveService] Archiving projects completed before ${cutoffDate.toISOString()}`);

    try {
      const completedProjects = await Project.findAll({
        where: {
          status: 'completed',
          updated_at: { [Op.lt]: cutoffDate },
          deleted_at: null
        },
        limit: batchSize
      });

      if (completedProjects.length === 0) {
        timer.end();
        logger.info('[ArchiveService] No projects to archive');
        return { archived: 0, tasksArchived: 0 };
      }

      let projectsArchived = 0;
      let tasksArchived = 0;

      for (const project of completedProjects) {
        if (dryRun) {
          logger.info(`[ArchiveService] [DRY RUN] Would archive project ${project.id}: ${project.name}`);
          projectsArchived++;

          const tasks = await Task.count({
            where: { project_id: project.id }
          });
          tasksArchived += tasks;
          continue;
        }

        try {
          const archivedProject = await this.archiveSingleProject(project);
          projectsArchived++;
          tasksArchived += archivedProject.tasksArchived;

          logger.info(`[ArchiveService] Archived project ${project.id}: ${project.name} (${archivedProject.tasksArchived} tasks)`);
        } catch (error) {
          logger.error(`[ArchiveService] Failed to archive project ${project.id}:`, error.message);
        }
      }

      timer.end();
      logger.info(`[ArchiveService] Archived ${projectsArchived} projects, ${tasksArchived} tasks`);

      return {
        archived: projectsArchived,
        tasksArchived,
        dryRun
      };

    } catch (error) {
      timer.end();
      logger.error('[ArchiveService] Archive failed:', error.message);
      throw error;
    }
  }

  static async archiveSingleProject(project) {
    const tasks = await Task.findAll({
      where: {
        project_id: project.id,
        deleted_at: null
      }
    });

    const projectArchiveData = {
      id: project.id,
      organization_id: project.organization_id,
      owner_id: project.owner_id,
      name: project.name,
      description: project.description,
      status: project.status,
      start_date: project.start_date,
      end_date: project.end_date,
      progress: project.progress,
      created_at: project.created_at,
      updated_at: project.updated_at,
      deleted_at: project.deleted_at
    };

    await ProjectArchive.create(projectArchiveData);

    let tasksArchived = 0;
    for (const task of tasks) {
      await TaskArchive.create({
        id: task.id,
        project_id: task.project_id,
        parent_id: task.parent_id,
        creator_id: task.creator_id,
        assignee_id: task.assignee_id,
        title: task.title,
        description: task.description,
        status: task.status,
        priority: task.priority,
        progress: task.progress,
        start_date: task.start_date,
        due_date: task.due_date,
        completed_date: task.completed_date,
        estimated_hours: task.estimated_hours,
        actual_hours: task.actual_hours,
        created_at: task.created_at,
        updated_at: task.updated_at,
        deleted_at: task.deleted_at
      });
      tasksArchived++;
    }

    await Task.destroy({
      where: { project_id: project.id },
      force: true
    });

    await project.destroy();

    return { tasksArchived };
  }

  static async archiveOldAuditLogs(options = {}) {
    const timer = globalMonitor.createTimer('archive_audit_logs');

    const {
      archiveDays = 30,
      batchSize = 1000
    } = options;

    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - archiveDays);

    logger.info(`[ArchiveService] Archiving audit logs before ${cutoffDate.toISOString()}`);

    let totalArchived = 0;

    try {
      while (true) {
        const oldLogs = await AuditLog.findAll({
          where: {
            created_at: { [Op.lt]: cutoffDate }
          },
          limit: batchSize
        });

        if (oldLogs.length === 0) {
          break;
        }

        const archiveData = oldLogs.map(log => ({
          id: log.id,
          organization_id: log.organization_id,
          user_id: log.user_id,
          action: log.action,
          resource_type: log.resource_type,
          resource_id: log.resource_id,
          old_values: log.old_values,
          new_values: log.new_values,
          ip_address: log.ip_address,
          user_agent: log.user_agent,
          created_at: log.created_at
        }));

        await AuditLogArchive.bulkCreate(archiveData);

        const idsToDelete = oldLogs.map(log => log.id);
        await AuditLog.destroy({
          where: { id: { [Op.in]: idsToDelete } }
        });

        totalArchived += oldLogs.length;
        logger.debug(`[ArchiveService] Archived batch: ${oldLogs.length} logs`);
      }

      timer.end();
      logger.info(`[ArchiveService] Total archived audit logs: ${totalArchived}`);

      return { archived: totalArchived };

    } catch (error) {
      timer.end();
      logger.error('[ArchiveService] Audit log archive failed:', error.message);
      throw error;
    }
  }

  static async getArchiveStats() {
    const [
      activeProjectCount,
      archivedProjectCount,
      activeTaskCount,
      archivedTaskCount,
      hotAuditCount,
      coldAuditCount
    ] = await Promise.all([
      Project.count({ where: { deleted_at: null } }),
      ProjectArchive.count(),
      Task.count({ where: { deleted_at: null } }),
      TaskArchive.count(),
      AuditLog.count(),
      AuditLogArchive.count()
    ]);

    return {
      projects: {
        active: activeProjectCount,
        archived: archivedProjectCount,
        total: activeProjectCount + archivedProjectCount
      },
      tasks: {
        active: activeTaskCount,
        archived: archivedTaskCount,
        total: activeTaskCount + archivedTaskCount
      },
      auditLogs: {
        hot: hotAuditCount,
        cold: coldAuditCount,
        total: hotAuditCount + coldAuditCount
      },
      generatedAt: new Date()
    };
  }

  static async queryArchivedProjects(organizationId, options = {}) {
    const {
      page = 1,
      limit = 20,
      search
    } = options;

    const where = { organization_id: organizationId };
    if (search) {
      where.name = { [Op.iLike]: `%${search}%` };
    }

    const offset = (page - 1) * limit;

    const { count, rows } = await ProjectArchive.findAndCountAll({
      where,
      limit,
      offset,
      order: [['archived_at', 'DESC']]
    });

    return {
      projects: rows,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  }

  static async restoreProject(projectId) {
    const archivedProject = await ProjectArchive.findByPk(projectId);
    if (!archivedProject) {
      throw new Error('Archived project not found');
    }

    logger.info(`[ArchiveService] Restoring project ${projectId}`);

    await Project.create({
      id: archivedProject.id,
      organization_id: archivedProject.organization_id,
      owner_id: archivedProject.owner_id,
      name: archivedProject.name,
      description: archivedProject.description,
      status: 'archived',
      start_date: archivedProject.start_date,
      end_date: archivedProject.end_date,
      progress: archivedProject.progress,
      created_at: archivedProject.created_at,
      updated_at: archivedProject.updated_at
    });

    const archivedTasks = await TaskArchive.findAll({
      where: { project_id: projectId }
    });

    let tasksRestored = 0;
    for (const archivedTask of archivedTasks) {
      await Task.create({
        id: archivedTask.id,
        project_id: archivedTask.project_id,
        parent_id: archivedTask.parent_id,
        creator_id: archivedTask.creator_id,
        assignee_id: archivedTask.assignee_id,
        title: archivedTask.title,
        description: archivedTask.description,
        status: archivedTask.status,
        priority: archivedTask.priority,
        progress: archivedTask.progress,
        start_date: archivedTask.start_date,
        due_date: archivedTask.due_date,
        completed_date: archivedTask.completed_date,
        estimated_hours: archivedTask.estimated_hours,
        actual_hours: archivedTask.actual_hours,
        created_at: archivedTask.created_at,
        updated_at: archivedTask.updated_at
      });
      tasksRestored++;
    }

    await TaskArchive.destroy({
      where: { project_id: projectId }
    });
    await archivedProject.destroy();

    logger.info(`[ArchiveService] Restored project ${projectId} with ${tasksRestored} tasks`);

    return {
      success: true,
      projectId,
      tasksRestored
    };
  }

  static async scheduleDailyArchive() {
    logger.info('[ArchiveService] Daily archive job scheduled');

    const runDaily = async () => {
      const now = new Date();
      if (now.getHours() === 2 && now.getMinutes() < 10) {
        logger.info('[ArchiveService] Running daily archive job...');
        try {
          await this.archiveOldProjects({ archiveDays: 90 });
          await this.archiveOldAuditLogs({ archiveDays: 30 });
          logger.info('[ArchiveService] Daily archive completed');
        } catch (error) {
          logger.error('[ArchiveService] Daily archive failed:', error.message);
        }
      }
    };

    setInterval(runDaily, 60 * 60 * 1000);
  }
}

module.exports = ArchiveService;
