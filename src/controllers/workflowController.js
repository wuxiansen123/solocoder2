const WorkflowService = require('../services/workflowService');
const PermissionService = require('../services/permissionService');

class WorkflowController {
  static async listWorkflows(req, res) {
    try {
      const { organizationId, userId } = req;
      const { page = 1, limit = 10, is_active } = req.query;

      const result = await WorkflowService.listWorkflowConfigs(organizationId, {
        page: parseInt(page),
        limit: parseInt(limit),
        is_active: is_active !== undefined ? is_active === 'true' : undefined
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

  static async getWorkflowDetail(req, res) {
    try {
      const { organizationId, userId } = req;
      const { workflowId } = req.params;

      const workflow = await WorkflowService.getWorkflowConfigDetail(
        parseInt(workflowId),
        organizationId
      );

      res.json({
        success: true,
        workflow
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async createWorkflow(req, res) {
    try {
      const { organizationId, userId } = req;
      const { name, description, project_type, states, transitions } = req.body;

      if (!name || !states || states.length === 0) {
        return res.status(400).json({
          success: false,
          error: '工作流名称和状态列表不能为空'
        });
      }

      const result = await WorkflowService.createWorkflowConfig(
        organizationId,
        userId,
        { name, description, project_type, states, transitions }
      );

      res.json({
        success: true,
        workflow: result.workflow,
        version: result.version
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async updateWorkflow(req, res) {
    try {
      const { organizationId, userId } = req;
      const { workflowId } = req.params;
      const { name, description, is_active, change_description } = req.body;

      const workflow = await WorkflowService.updateWorkflowConfig(
        parseInt(workflowId),
        organizationId,
        userId,
        { name, description, is_active, change_description }
      );

      res.json({
        success: true,
        workflow
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async deleteWorkflow(req, res) {
    try {
      const { organizationId, userId } = req;
      const { workflowId } = req.params;

      const result = await WorkflowService.deleteWorkflowConfig(
        parseInt(workflowId),
        organizationId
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

  static async getAvailableTransitions(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;

      const result = await WorkflowService.getAvailableTransitions(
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

  static async executeTransition(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;
      const { transitionId, comment } = req.body;

      if (!transitionId) {
        return res.status(400).json({
          success: false,
          error: '流转规则ID不能为空'
        });
      }

      const result = await WorkflowService.executeTransition(
        parseInt(taskId),
        parseInt(transitionId),
        userId,
        comment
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

  static async getWorkflowByProjectType(req, res) {
    try {
      const { organizationId, userId } = req;
      const { projectType = 'default' } = req.params;

      const workflow = await WorkflowService.getWorkflowByProjectType(
        organizationId,
        projectType
      );

      res.json({
        success: true,
        workflow
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }
}

module.exports = WorkflowController;
