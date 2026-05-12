const ReportService = require('../services/reportService');

class ReportController {
  static async getProjectStatistics(req, res) {
    try {
      const { projectId } = req.params;

      const stats = await ReportService.getProjectStatistics(parseInt(projectId));

      res.json({
        success: true,
        ...stats
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async calculateProjectHealthScore(req, res) {
    try {
      const { projectId } = req.params;

      const result = await ReportService.calculateProjectHealthScore(parseInt(projectId));

      res.json({
        success: true,
        ...result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async getDashboardData(req, res) {
    try {
      const { organizationId, userId } = req;
      const { startDate, endDate, projectIds } = req.query;

      let parsedProjectIds;
      if (projectIds) {
        try {
          parsedProjectIds = typeof projectIds === 'string'
            ? projectIds.split(',').map(id => parseInt(id.trim()))
            : projectIds;
        } catch (e) {
          parsedProjectIds = undefined;
        }
      }

      const dashboard = await ReportService.getDashboardData(
        organizationId,
        userId,
        {
          startDate,
          endDate,
          projectIds: parsedProjectIds
        }
      );

      res.json({
        success: true,
        ...dashboard
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async createExportJob(req, res) {
    try {
      const { userId } = req;
      const { projectId } = req.params;
      const { exportType, format = 'csv' } = req.body;

      if (!exportType) {
        return res.status(400).json({
          success: false,
          error: '导出类型不能为空'
        });
      }

      const validTypes = ['tasks', 'project_stats', 'member_load'];
      if (!validTypes.includes(exportType)) {
        return res.status(400).json({
          success: false,
          error: '无效的导出类型'
        });
      }

      const validFormats = ['csv', 'xlsx'];
      if (!validFormats.includes(format)) {
        return res.status(400).json({
          success: false,
          error: '无效的导出格式'
        });
      }

      const job = await ReportService.createExportJob(
        parseInt(projectId),
        exportType,
        format,
        userId
      );

      res.json({
        success: true,
        job,
        message: '导出任务已创建，请稍后查看导出结果'
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async getExportJobStatus(req, res) {
    try {
      const { userId } = req;
      const { jobId } = req.params;

      const job = await ReportService.getExportJobStatus(
        parseInt(jobId),
        userId
      );

      res.json({
        success: true,
        job
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async listExportJobs(req, res) {
    try {
      const { userId } = req;
      const { page = 1, limit = 20 } = req.query;

      const result = await ReportService.listExportJobs(userId, {
        page: parseInt(page),
        limit: parseInt(limit)
      });

      res.json({
        success: true,
        ...result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }
}

module.exports = ReportController;
