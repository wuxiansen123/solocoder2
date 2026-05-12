const CriticalPathService = require('../services/criticalPathService');

class CriticalPathController {
  static async calculateCriticalPath(req, res) {
    try {
      const { projectId } = req.params;
      const { userId } = req;
      const { forceRecalculate = 'false' } = req.query;

      const result = await CriticalPathService.calculateCriticalPath(
        parseInt(projectId),
        {
          forceRecalculate: forceRecalculate === 'true',
          userId
        }
      );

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

  static async getTaskCriticalPathInfo(req, res) {
    try {
      const { taskId } = req.params;

      const result = await CriticalPathService.getTaskCriticalPathInfo(
        parseInt(taskId)
      );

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

  static async addTaskDependency(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;
      const { dependsOnTaskId, dependencyType = 'finish_to_start', lagDays = 0 } = req.body;

      if (!dependsOnTaskId) {
        return res.status(400).json({
          success: false,
          error: '依赖任务ID不能为空'
        });
      }

      const validTypes = ['finish_to_start', 'start_to_start', 'finish_to_finish', 'start_to_finish'];
      if (!validTypes.includes(dependencyType)) {
        return res.status(400).json({
          success: false,
          error: '无效的依赖类型'
        });
      }

      const dependency = await CriticalPathService.addTaskDependency(
        parseInt(taskId),
        parseInt(dependsOnTaskId),
        dependencyType,
        parseInt(lagDays),
        userId
      );

      res.json({
        success: true,
        dependency
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async removeTaskDependency(req, res) {
    try {
      const { userId } = req;
      const { taskId, dependsOnTaskId } = req.params;

      const result = await CriticalPathService.removeTaskDependency(
        parseInt(taskId),
        parseInt(dependsOnTaskId),
        userId
      );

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

  static async handleTaskDelay(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;

      const result = await CriticalPathService.handleTaskDelay(
        parseInt(taskId),
        userId
      );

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

  static async detectCyclicDependencies(req, res) {
    try {
      const { projectId } = req.params;
      const { taskId, dependsOnTaskId } = req.query;

      if (!taskId || !dependsOnTaskId) {
        return res.status(400).json({
          success: false,
          error: '任务ID和依赖任务ID不能为空'
        });
      }

      const result = await CriticalPathService.detectCyclicDependencies(
        parseInt(projectId),
        parseInt(taskId),
        parseInt(dependsOnTaskId)
      );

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

  static async getDependentTasks(req, res) {
    try {
      const { taskId } = req.params;

      const result = await CriticalPathService.getDependentTasks(parseInt(taskId));

      res.json({
        success: true,
        dependentTasks: result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }
}

module.exports = CriticalPathController;
