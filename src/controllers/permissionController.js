const PermissionService = require('../services/permissionService');

class PermissionController {
  static async getTaskPermissions(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;

      const permissions = await PermissionService.getTaskPermissions(
        parseInt(taskId),
        userId
      );

      res.json({
        success: true,
        permissions
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async checkTaskPermission(req, res) {
    try {
      const { userId } = req;
      const { taskId, permission } = req.params;

      const hasPermission = await PermissionService.checkTaskPermission(
        parseInt(taskId),
        userId,
        permission
      );

      res.json({
        success: true,
        hasPermission
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async setTaskPermission(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;
      const { targetUserId, permission_type, permissions } = req.body;

      if (!targetUserId || !permission_type) {
        return res.status(400).json({
          success: false,
          error: '目标用户ID和权限类型不能为空'
        });
      }

      const result = await PermissionService.setTaskPermission(
        parseInt(taskId),
        parseInt(targetUserId),
        { permission_type, permissions },
        userId
      );

      res.json({
        success: true,
        taskPermission: result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async removeTaskPermission(req, res) {
    try {
      const { userId } = req;
      const { taskId, targetUserId } = req.params;

      const result = await PermissionService.removeTaskPermission(
        parseInt(taskId),
        parseInt(targetUserId),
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

  static async addFollower(req, res) {
    try {
      const { userId } = req;
      const { taskId } = req.params;
      const { targetUserId } = req.body;

      if (!targetUserId) {
        return res.status(400).json({
          success: false,
          error: '目标用户ID不能为空'
        });
      }

      const result = await PermissionService.addFollower(
        parseInt(taskId),
        parseInt(targetUserId),
        userId
      );

      res.json({
        success: true,
        follower: result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async removeFollower(req, res) {
    try {
      const { userId } = req;
      const { taskId, targetUserId } = req.params;

      const result = await PermissionService.removeFollower(
        parseInt(taskId),
        parseInt(targetUserId),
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

  static async getTaskFollowers(req, res) {
    try {
      const { taskId } = req.params;

      const followers = await PermissionService.getTaskFollowers(parseInt(taskId));

      res.json({
        success: true,
        followers
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async getFieldPermissions(req, res) {
    try {
      const { organizationId } = req;
      const { resourceType = 'task' } = req.query;

      const permissions = await PermissionService.getFieldPermissions(
        organizationId,
        resourceType
      );

      res.json({
        success: true,
        fieldPermissions: permissions
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async checkFieldPermission(req, res) {
    try {
      const { organizationId } = req;
      const { resourceType, fieldName, userRole, action = 'view' } = req.query;

      if (!resourceType || !fieldName || !userRole) {
        return res.status(400).json({
          success: false,
          error: '资源类型、字段名称和用户角色不能为空'
        });
      }

      const hasPermission = await PermissionService.checkFieldPermission(
        organizationId,
        resourceType,
        fieldName,
        userRole,
        action
      );

      res.json({
        success: true,
        hasPermission
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async setFieldPermission(req, res) {
    try {
      const { organizationId, userId } = req;
      const {
        resource_type,
        field_name,
        field_label,
        visible_roles,
        editable_roles,
        is_required
      } = req.body;

      if (!resource_type || !field_name) {
        return res.status(400).json({
          success: false,
          error: '资源类型和字段名称不能为空'
        });
      }

      const result = await PermissionService.setFieldPermission(
        organizationId,
        {
          resource_type,
          field_name,
          field_label,
          visible_roles,
          editable_roles,
          is_required
        },
        userId
      );

      res.json({
        success: true,
        fieldPermission: result
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  static async getAuditLogs(req, res) {
    try {
      const { organizationId } = req;
      const {
        userId,
        action,
        resourceType,
        resourceId,
        startDate,
        endDate,
        page = 1,
        limit = 20
      } = req.query;

      const result = await PermissionService.getAuditLogs(organizationId, {
        userId: userId ? parseInt(userId) : undefined,
        action,
        resourceType,
        resourceId: resourceId ? parseInt(resourceId) : undefined,
        startDate,
        endDate,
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

  static async getAuditLogDetail(req, res) {
    try {
      const { organizationId } = req;
      const { logId } = req.params;

      const log = await PermissionService.getAuditLogDetail(
        parseInt(logId),
        organizationId
      );

      res.json({
        success: true,
        log
      });
    } catch (error) {
      res.status(error.statusCode || 500).json({
        success: false,
        error: error.message
      });
    }
  }
}

module.exports = PermissionController;
