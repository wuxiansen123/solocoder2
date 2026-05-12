const {
  Project,
  Task,
  TaskDependency,
  ProjectMember,
  User,
  ProjectHealthSnapshot,
  ReportJob,
  CriticalPathCache,
  WorkflowInstance
} = require('../models');
const logger = require('../utils/logger');
const { cacheClient } = require('../config/redis');
const { publishNotification } = require('../config/rabbitmq');
const AppError = require('../middleware/errorHandler').AppError;
const { PassThrough } = require('stream');
const moment = require('moment');
const { sequelize } = require('../config/database');
const Op = require('sequelize').Op;

const CACHE_TTL = 300;
const EXCEL_HEADER = [
  '任务ID', '任务标题', '负责人', '状态', '优先级',
  '开始时间', '截止时间', '完成时间', '进度(%)',
  '预估工时', '实际工时', '创建人', '创建时间'
];

class ReportService {
  static async getProjectStatistics(projectId) {
    const cacheKey = `project_stats:${projectId}`;

    if (cacheClient) {
      try {
        const cached = await cacheClient.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (e) {}
    }

    const project = await Project.findByPk(projectId);
    if (!project) {
      throw new AppError('PROJECT_NOT_FOUND', '项目不存在', 404);
    }

    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      include: [
        { model: User, as: 'assignee' },
        { model: User, as: 'creator' }
      ]
    });

    const stats = this.calculateProjectStatistics(project, tasks);

    if (cacheClient) {
      try {
        await cacheClient.set(cacheKey, JSON.stringify(stats), { EX: CACHE_TTL });
      } catch (e) {}
    }

    return stats;
  }

  static calculateProjectStatistics(project, tasks) {
    const now = new Date();
    const totalTasks = tasks.length;

    const completedTasks = tasks.filter(t => t.status === 'completed').length;
    const inProgressTasks = tasks.filter(t => t.status === 'in_progress').length;
    const pendingTasks = tasks.filter(t => t.status === 'pending').length;
    const cancelledTasks = tasks.filter(t => t.status === 'cancelled').length;
    const overdueTasks = tasks.filter(t => 
      t.status !== 'completed' && t.status !== 'cancelled' &&
      t.due_date && new Date(t.due_date) < now
    ).length;

    const atRiskTasks = tasks.filter(t => 
      t.status !== 'completed' && t.status !== 'cancelled' &&
      t.due_date && new Date(t.due_date) < new Date(now.getTime() + 3 * 24 * 60 * 60 * 1000)
    ).length;

    const completionRate = totalTasks > 0 ? Math.round((completedTasks / totalTasks) * 100) : 0;
    const overdueRate = totalTasks > 0 ? Math.round((overdueTasks / totalTasks) * 100) : 0;

    const totalEstimatedHours = tasks.reduce((sum, t) => sum + (t.estimated_hours || 0), 0);
    const totalActualHours = tasks.reduce((sum, t) => sum + (t.actual_hours || 0), 0);

    const memberLoad = this.calculateMemberLoad(tasks);
    const statusDistribution = {
      pending: pendingTasks,
      in_progress: inProgressTasks,
      completed: completedTasks,
      cancelled: cancelledTasks,
      overdue: overdueTasks,
      at_risk: atRiskTasks
    };

    const progressDistribution = this.calculateProgressDistribution(tasks);
    const weeklyProgress = this.calculateWeeklyProgress(tasks);

    return {
      project: {
        id: project.id,
        name: project.name,
        start_date: project.start_date,
        end_date: project.end_date
      },
      summary: {
        totalTasks,
        completedTasks,
        inProgressTasks,
        pendingTasks,
        cancelledTasks,
        overdueTasks,
        atRiskTasks
      },
      rates: {
        completionRate,
        overdueRate
      },
      workHours: {
        totalEstimatedHours,
        totalActualHours,
        hoursDifference: totalEstimatedHours - totalActualHours
      },
      memberLoad,
      statusDistribution,
      progressDistribution,
      weeklyProgress,
      calculatedAt: new Date()
    };
  }

  static calculateMemberLoad(tasks) {
    const memberMap = new Map();

    for (const task of tasks) {
      if (!task.assignee_id) continue;

      const key = task.assignee_id;
      if (!memberMap.has(key)) {
        memberMap.set(key, {
          userId: task.assignee_id,
          userName: task.assignee?.name || 'Unknown',
          totalTasks: 0,
          completedTasks: 0,
          inProgressTasks: 0,
          pendingTasks: 0,
          estimatedHours: 0,
          actualHours: 0
        });
      }

      const member = memberMap.get(key);
      member.totalTasks++;
      member.estimatedHours += task.estimated_hours || 0;
      member.actualHours += task.actual_hours || 0;

      if (task.status === 'completed') member.completedTasks++;
      else if (task.status === 'in_progress') member.inProgressTasks++;
      else if (task.status === 'pending') member.pendingTasks++;
    }

    const members = Array.from(memberMap.values());
    const maxTasks = Math.max(...members.map(m => m.totalTasks), 1);

    return members.map(m => ({
      ...m,
      completionRate: m.totalTasks > 0 ? Math.round((m.completedTasks / m.totalTasks) * 100) : 0,
      loadPercentage: Math.round((m.totalTasks / maxTasks) * 100)
    })).sort((a, b) => b.totalTasks - a.totalTasks);
  }

  static calculateProgressDistribution(tasks) {
    const ranges = [
      { label: '0-20%', min: 0, max: 20, count: 0 },
      { label: '21-50%', min: 21, max: 50, count: 0 },
      { label: '51-80%', min: 51, max: 80, count: 0 },
      { label: '81-99%', min: 81, max: 99, count: 0 },
      { label: '100%', min: 100, max: 100, count: 0 }
    ];

    for (const task of tasks) {
      const progress = task.progress || 0;
      for (const range of ranges) {
        if (progress >= range.min && progress <= range.max) {
          range.count++;
          break;
        }
      }
    }

    return ranges;
  }

  static calculateWeeklyProgress(tasks) {
    const weeks = [];
    const now = new Date();

    for (let i = 3; i >= 0; i--) {
      const weekStart = new Date(now);
      weekStart.setDate(weekStart.getDate() - i * 7);
      weekStart.setHours(0, 0, 0, 0);

      const weekEnd = new Date(weekStart);
      weekEnd.setDate(weekEnd.getDate() + 6);
      weekEnd.setHours(23, 59, 59, 999);

      const weekTasks = tasks.filter(t => {
        if (!t.created_at) return false;
        const created = new Date(t.created_at);
        return created >= weekStart && created <= weekEnd;
      });

      const completedTasks = tasks.filter(t => {
        if (!t.completed_date) return false;
        const completed = new Date(t.completed_date);
        return completed >= weekStart && completed <= weekEnd;
      });

      weeks.push({
        week: `第${4 - i}周`,
        startDate: weekStart,
        endDate: weekEnd,
        tasksCreated: weekTasks.length,
        tasksCompleted: completedTasks.length
      });
    }

    return weeks;
  }

  static async calculateProjectHealthScore(projectId) {
    const project = await Project.findByPk(projectId);
    if (!project) {
      throw new AppError('PROJECT_NOT_FOUND', '项目不存在', 404);
    }

    const stats = await this.getProjectStatistics(projectId);

    const scores = {};
    scores.schedule = this.calculateScheduleScore(stats);
    scores.progress = this.calculateProgressScore(stats);
    scores.quality = await this.calculateQualityScore(projectId);
    scores.resources = this.calculateResourcesScore(stats);
    scores.risk = this.calculateRiskScore(stats);

    const weights = {
      schedule: 0.25,
      progress: 0.30,
      quality: 0.15,
      resources: 0.15,
      risk: 0.15
    };

    const overallScore = Object.keys(scores).reduce((sum, key) => {
      return sum + (scores[key] * (weights[key] || 0));
    }, 0);

    const healthLevel = this.getHealthLevel(overallScore);

    const snapshot = await ProjectHealthSnapshot.create({
      project_id: projectId,
      overall_score: Math.round(overallScore),
      schedule_score: scores.schedule,
      progress_score: scores.progress,
      quality_score: scores.quality,
      resources_score: scores.resources,
      risk_score: scores.risk,
      health_level: healthLevel,
      metrics: {
        completionRate: stats.rates.completionRate,
        overdueRate: stats.rates.overdueRate,
        totalTasks: stats.summary.totalTasks,
        overdueTasks: stats.summary.overdueTasks
      }
    });

    return {
      overallScore: Math.round(overallScore),
      healthLevel,
      scores,
      snapshotId: snapshot.id,
      calculatedAt: new Date()
    };
  }

  static calculateScheduleScore(stats) {
    const totalTasks = stats.summary.totalTasks;
    const overdueTasks = stats.summary.overdueTasks;

    if (totalTasks === 0) return 100;

    const overdueRate = overdueTasks / totalTasks;
    let score = 100 - (overdueRate * 100);

    if (overdueTasks === 0) score = Math.min(100, score + 10);

    return Math.max(0, Math.min(100, score));
  }

  static calculateProgressScore(stats) {
    return stats.rates.completionRate;
  }

  static async calculateQualityScore(projectId) {
    const completedTasks = await Task.findAll({
      where: {
        project_id: projectId,
        status: 'completed',
        deleted_at: null
      }
    });

    if (completedTasks.length === 0) return 100;

    const onTimeCompleted = completedTasks.filter(t => {
      if (!t.completed_date || !t.due_date) return true;
      return new Date(t.completed_date) <= new Date(t.due_date);
    }).length;

    return Math.round((onTimeCompleted / completedTasks.length) * 100);
  }

  static calculateResourcesScore(stats) {
    const memberLoad = stats.memberLoad;
    if (memberLoad.length === 0) return 100;

    const avgLoad = memberLoad.reduce((sum, m) => sum + m.loadPercentage, 0) / memberLoad.length;

    let score;
    if (avgLoad >= 70 && avgLoad <= 90) {
      score = 100;
    } else if (avgLoad < 40) {
      score = 60;
    } else if (avgLoad > 95) {
      score = 70;
    } else {
      score = 85;
    }

    return score;
  }

  static calculateRiskScore(stats) {
    const atRiskTasks = stats.summary.atRiskTasks;
    const totalTasks = stats.summary.totalTasks;

    if (totalTasks === 0) return 100;

    const riskRate = atRiskTasks / totalTasks;
    return Math.max(0, Math.round(100 - (riskRate * 50)));
  }

  static getHealthLevel(score) {
    if (score >= 85) return 'excellent';
    if (score >= 70) return 'good';
    if (score >= 50) return 'fair';
    if (score >= 30) return 'poor';
    return 'critical';
  }

  static async getDashboardData(organizationId, userId, filters = {}) {
    const { startDate, endDate, projectIds } = filters;

    const cacheKey = `dashboard:${organizationId}:${userId}:${startDate || 'all'}:${endDate || 'all'}`;

    if (cacheClient) {
      try {
        const cached = await cacheClient.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (e) {}
    }

    const projectWhere = { organization_id: organizationId, deleted_at: null };
    if (projectIds && projectIds.length > 0) {
      projectWhere.id = { [Op.in]: projectIds };
    }

    const Op = require('sequelize').Op;
    if (startDate || endDate) {
      projectWhere.created_at = {};
      if (startDate) projectWhere.created_at[Op.gte] = new Date(startDate);
      if (endDate) projectWhere.created_at[Op.lte] = new Date(endDate);
    }

    const projects = await Project.findAll({
      where: projectWhere,
      include: [
        {
          model: ProjectMember,
          as: 'members',
          where: { user_id: userId }
        }
      ]
    });

    const projectIdsList = projects.map(p => p.id);

    const tasks = await Task.findAll({
      where: {
        project_id: { [Op.in]: projectIdsList },
        deleted_at: null
      }
    });

    const projectMembers = await ProjectMember.findAll({
      where: { project_id: { [Op.in]: projectIdsList } },
      include: [{ model: User, as: 'user' }]
    });

    const dashboard = {
      summary: {
        totalProjects: projects.length,
        activeProjects: projects.filter(p => p.status === 'active').length,
        totalTasks: tasks.length,
        completedTasks: tasks.filter(t => t.status === 'completed').length,
        overdueTasks: tasks.filter(t => 
          t.status !== 'completed' && t.status !== 'cancelled' &&
          t.due_date && new Date(t.due_date) < new Date()
        ).length,
        totalMembers: new Set(projectMembers.map(pm => pm.user_id)).size
      },
      projects: projects.map(p => ({
        id: p.id,
        name: p.name,
        status: p.status,
        progress: p.progress || 0,
        start_date: p.start_date,
        end_date: p.end_date,
        tasks_count: tasks.filter(t => t.project_id === p.id).length
      })),
      myTasks: tasks.filter(t => t.assignee_id === userId).slice(0, 10).map(t => ({
        id: t.id,
        title: t.title,
        status: t.status,
        progress: t.progress || 0,
        due_date: t.due_date,
        priority: t.priority
      })),
      activity: await this.getRecentActivity(projectIdsList, userId),
      recentProjects: projects.slice(0, 5),
      riskSummary: {
        critical: projects.filter(p => p.status === 'at_risk').length,
        warning: projects.filter(p => p.status === 'delayed').length,
        normal: projects.filter(p => p.status === 'active' || p.status === 'planning').length
      },
      calculatedAt: new Date()
    };

    if (cacheClient) {
      try {
        await cacheClient.set(cacheKey, JSON.stringify(dashboard), { EX: CACHE_TTL });
      } catch (e) {}
    }

    return dashboard;
  }

  static async getRecentActivity(projectIds, userId) {
    const Op = require('sequelize').Op;

    const recentTasks = await Task.findAll({
      where: {
        project_id: { [Op.in]: projectIds },
        deleted_at: null
      },
      order: [['updated_at', 'DESC']],
      limit: 10,
      include: [
        { model: User, as: 'creator', attributes: ['id', 'name'] }
      ]
    });

    return recentTasks.map(t => ({
      type: 'task_update',
      taskId: t.id,
      title: t.title,
      action: t.status === 'completed' ? '完成任务' : '更新任务',
      user: t.creator?.name,
      timestamp: t.updated_at
    }));
  }

  static async createExportJob(projectId, exportType, format, userId) {
    const job = await ReportJob.create({
      project_id: projectId,
      export_type: exportType,
      format: format,
      status: 'pending',
      created_by: userId
    });

    process.nextTick(() => {
      this.processExportJob(job.id).catch(error => {
        logger.error('导出任务处理失败:', error);
      });
    });

    return job;
  }

  static async processExportJob(jobId) {
    const job = await ReportJob.findByPk(jobId);
    if (!job) return;

    try {
      await job.update({ status: 'processing', started_at: new Date() });

      let filePath, fileUrl, recordCount;

      switch (job.export_type) {
        case 'tasks':
          ({ filePath, fileUrl, recordCount } = await this.exportTasks(job.project_id, job.format));
          break;
        case 'project_stats':
          ({ filePath, fileUrl, recordCount } = await this.exportProjectStats(job.project_id, job.format));
          break;
        case 'member_load':
          ({ filePath, fileUrl, recordCount } = await this.exportMemberLoad(job.project_id, job.format));
          break;
        default:
          throw new AppError('INVALID_EXPORT_TYPE', '无效的导出类型', 400);
      }

      await job.update({
        status: 'completed',
        file_path: filePath,
        file_url: fileUrl,
        record_count: recordCount,
        completed_at: new Date()
      });

      publishNotification({
        type: 'export_completed',
        userId: job.created_by,
        title: '导出完成',
        content: `您的导出任务已完成，共导出 ${recordCount} 条记录`,
        data: {
          jobId: job.id,
          fileUrl,
          recordCount
        }
      });

    } catch (error) {
      logger.error('导出任务失败:', error);
      await job.update({
        status: 'failed',
        error_message: error.message,
        completed_at: new Date()
      });

      publishNotification({
        type: 'export_failed',
        userId: job.created_by,
        title: '导出失败',
        content: `您的导出任务失败: ${error.message}`,
        data: { jobId: job.id }
      });
    }
  }

  static async exportTasks(projectId, format) {
    const tasks = await Task.findAll({
      where: { project_id: projectId, deleted_at: null },
      include: [
        { model: User, as: 'assignee', attributes: ['id', 'name'] },
        { model: User, as: 'creator', attributes: ['id', 'name'] }
      ]
    });

    const records = tasks.map(t => ({
      id: t.id,
      title: t.title,
      assignee: t.assignee?.name || '未分配',
      status: this.formatStatus(t.status),
      priority: this.formatPriority(t.priority),
      start_date: t.start_date ? moment(t.start_date).format('YYYY-MM-DD') : '',
      due_date: t.due_date ? moment(t.due_date).format('YYYY-MM-DD') : '',
      completed_date: t.completed_date ? moment(t.completed_date).format('YYYY-MM-DD') : '',
      progress: t.progress || 0,
      estimated_hours: t.estimated_hours || 0,
      actual_hours: t.actual_hours || 0,
      creator: t.creator?.name || '',
      created_at: t.created_at ? moment(t.created_at).format('YYYY-MM-DD HH:mm:ss') : ''
    }));

    let filePath, fileUrl;
    const timestamp = moment().format('YYYYMMDDHHmmss');
    const fileName = `tasks_export_${projectId}_${timestamp}`;

    if (format === 'csv') {
      filePath = `/tmp/${fileName}.csv`;
      await this.writeCsv(filePath, records);
    } else {
      filePath = `/tmp/${fileName}.xlsx`;
      await this.writeExcel(filePath, records);
    }

    fileUrl = `/exports/${fileName}.${format}`;

    return { filePath, fileUrl, recordCount: records.length };
  }

  static async exportProjectStats(projectId, format) {
    const stats = await this.getProjectStatistics(projectId);
    const health = await this.calculateProjectHealthScore(projectId);

    const records = [
      { metric: '项目名称', value: stats.project.name },
      { metric: '任务总数', value: stats.summary.totalTasks },
      { metric: '已完成', value: stats.summary.completedTasks },
      { metric: '进行中', value: stats.summary.inProgressTasks },
      { metric: '待处理', value: stats.summary.pendingTasks },
      { metric: '已取消', value: stats.summary.cancelledTasks },
      { metric: '已延期', value: stats.summary.overdueTasks },
      { metric: '有风险', value: stats.summary.atRiskTasks },
      { metric: '完成率', value: `${stats.rates.completionRate}%` },
      { metric: '延期率', value: `${stats.rates.overdueRate}%` },
      { metric: '预估总工时', value: stats.workHours.totalEstimatedHours },
      { metric: '实际总工时', value: stats.workHours.totalActualHours },
      { metric: '健康评分', value: `${health.overallScore}分` },
      { metric: '健康等级', value: this.formatHealthLevel(health.healthLevel) },
      { metric: '生成时间', value: moment().format('YYYY-MM-DD HH:mm:ss') }
    ];

    const timestamp = moment().format('YYYYMMDDHHmmss');
    const fileName = `project_stats_${projectId}_${timestamp}`;
    const filePath = `/tmp/${fileName}.${format === 'csv' ? 'csv' : 'xlsx'}`;

    if (format === 'csv') {
      await this.writeCsv(filePath, records);
    } else {
      await this.writeExcel(filePath, records);
    }

    return {
      filePath,
      fileUrl: `/exports/${fileName}.${format}`,
      recordCount: records.length
    };
  }

  static async exportMemberLoad(projectId, format) {
    const stats = await this.getProjectStatistics(projectId);
    const records = stats.memberLoad.map(m => ({
      userId: m.userId,
      userName: m.userName,
      totalTasks: m.totalTasks,
      completedTasks: m.completedTasks,
      inProgressTasks: m.inProgressTasks,
      pendingTasks: m.pendingTasks,
      completionRate: `${m.completionRate}%`,
      loadPercentage: `${m.loadPercentage}%`,
      estimatedHours: m.estimatedHours,
      actualHours: m.actualHours
    }));

    const timestamp = moment().format('YYYYMMDDHHmmss');
    const fileName = `member_load_${projectId}_${timestamp}`;
    const filePath = `/tmp/${fileName}.${format === 'csv' ? 'csv' : 'xlsx'}`;

    if (format === 'csv') {
      await this.writeCsv(filePath, records);
    } else {
      await this.writeExcel(filePath, records);
    }

    return {
      filePath,
      fileUrl: `/exports/${fileName}.${format}`,
      recordCount: records.length
    };
  }

  static async writeCsv(filePath, records) {
    const fs = require('fs');
    const { createWriteStream } = require('fs');

    if (records.length === 0) {
      fs.writeFileSync(filePath, '');
      return;
    }

    const headers = Object.keys(records[0]);
    const writeStream = createWriteStream(filePath, { encoding: 'utf8' });

    writeStream.write('\ufeff');
    writeStream.write(headers.join(',') + '\n');

    for (const record of records) {
      const row = headers.map(h => {
        const value = record[h];
        if (value === null || value === undefined) return '';
        const str = String(value);
        if (str.includes(',') || str.includes('"') || str.includes('\n')) {
          return '"' + str.replace(/"/g, '""') + '"';
        }
        return str;
      }).join(',');
      writeStream.write(row + '\n');
    }

    writeStream.end();

    return new Promise((resolve, reject) => {
      writeStream.on('finish', resolve);
      writeStream.on('error', reject);
    });
  }

  static async writeExcel(filePath, records) {
    const fs = require('fs');

    if (records.length === 0) {
      fs.writeFileSync(filePath, '');
      return;
    }

    const headers = Object.keys(records[0]);

    const xmlContent = this.generateSimpleExcel(headers, records);
    fs.writeFileSync(filePath, xmlContent);
  }

  static generateSimpleExcel(headers, records) {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += '<?mso-application progid="Excel.Sheet"?>\n';
    xml += '<Workbook xmlns="urn:schemas-microsoft-com:office:spreadsheet"\n';
    xml += ' xmlns:ss="urn:schemas-microsoft-com:office:spreadsheet">\n';
    xml += '<Worksheet ss:Name="Sheet1">\n';
    xml += '<Table>\n';

    xml += '<Row>\n';
    for (const header of headers) {
      xml += `<Cell><Data ss:Type="String">${this.escapeXml(header)}</Data></Cell>\n`;
    }
    xml += '</Row>\n';

    for (const record of records) {
      xml += '<Row>\n';
      for (const header of headers) {
        const value = record[header];
        const type = typeof value === 'number' ? 'Number' : 'String';
        const cellValue = value !== null && value !== undefined ? String(value) : '';
        xml += `<Cell><Data ss:Type="${type}">${this.escapeXml(cellValue)}</Data></Cell>\n`;
      }
      xml += '</Row>\n';
    }

    xml += '</Table>\n';
    xml += '</Worksheet>\n';
    xml += '</Workbook>\n';

    return xml;
  }

  static escapeXml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&apos;');
  }

  static formatStatus(status) {
    const map = {
      pending: '待处理',
      in_progress: '进行中',
      review: '审核中',
      completed: '已完成',
      cancelled: '已取消',
      blocked: '已阻塞'
    };
    return map[status] || status;
  }

  static formatPriority(priority) {
    const map = {
      low: '低',
      medium: '中',
      high: '高',
      urgent: '紧急'
    };
    return map[priority] || priority;
  }

  static formatHealthLevel(level) {
    const map = {
      excellent: '优秀',
      good: '良好',
      fair: '一般',
      poor: '较差',
      critical: '危险'
    };
    return map[level] || level;
  }

  static async getExportJobStatus(jobId, userId) {
    const job = await ReportJob.findOne({
      where: { id: jobId, created_by: userId }
    });

    if (!job) {
      throw new AppError('JOB_NOT_FOUND', '导出任务不存在', 404);
    }

    return job;
  }

  static async listExportJobs(userId, options = {}) {
    const { page = 1, limit = 20 } = options;
    const offset = (page - 1) * limit;

    const { count, rows } = await ReportJob.findAndCountAll({
      where: { created_by: userId },
      order: [['created_at', 'DESC']],
      limit,
      offset,
      include: [{ model: Project, as: 'project' }]
    });

    return {
      jobs: rows,
      pagination: {
        page,
        limit,
        total: count,
        pages: Math.ceil(count / limit)
      }
    };
  }

  static async invalidateProjectStatsCache(projectId) {
    if (cacheClient) {
      try {
        await cacheClient.del(`project_stats:${projectId}`);
      } catch (e) {
        logger.warn('清除项目统计缓存失败:', e.message);
      }
    }
  }
}

module.exports = ReportService;
