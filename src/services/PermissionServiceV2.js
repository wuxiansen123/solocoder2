const { Task, User, ProjectMember, TaskPermission, FieldPermission } = require('../models');
const logger = require('../utils/logger');
const { globalCache } = require('../utils/MultiLevelCache');
const { globalBatcher } = require('../utils/AuditLogBatcher');
const AppError = require('../middleware/errorHandler').AppError;

const DEFAULT_PERMISSIONS = {
  creator: { view: true, comment: true, edit: true, change_status: true, delete: true },
  assignee: { view: true, comment: true, edit: false, change_status: true, delete: false },
  follower: { view: true, comment: true, edit: false, change_status: false, delete: false },
  member: { view: true, comment: true, edit: false, change_status: false, delete: false },
  project_manager: { view: true, comment: true, edit: true, change_status: true, delete: true },
  admin: { view: true, comment: true, edit: true, change_status: true, delete: true }
};

class PermissionServiceV2 {
  static async logAudit(options) {
    const {
      organizationId,
      userId,
      action,
      resourceType,
      resourceId,
      oldValues = null,
      newValues = null,
      ipAddress = null,
      userAgent = null
    } = options;

    globalBatcher.log({
      organization_id: organizationId,
      user_id: userId,
      action,
      resource_type: resourceType,
      resource_id: resourceId,
      old_values: oldValues,
      new_values: newValues,
      ip_address: ipAddress,
      user_agent: userAgent
    });
  }

  static async getTaskPermissions(taskId, userId) {
    const cacheKey = `task_perm:${taskId}:${userId}`;

    const cached = globalCache.localCache.get(cacheKey);
    if (cached) {
      return cached;
    }

    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const [user, projectMember] = await Promise.all([
      User.findByPk(userId),
      ProjectMember.findOne({
        where: { project_id: task.project_id, user_id: userId }
      })
    ]);

    const permissions = this.calculateTaskPermissions(task, user, projectMember);

    globalCache.localCache.set(cacheKey, permissions, 60);
    return permissions;
  }

  static calculateTaskPermissions(task, user, projectMember) {
    const permissions = {
      view: false,
      comment: false,
      edit: false,
      change_status: false,
      delete: false,
      assign: false,
      role: user?.role || 'member',
      permissionType: null
    };

    if (!user) {
      return permissions;
    }

    if (user.role === 'admin') {
      Object.assign(permissions, DEFAULT_PERMISSIONS.admin, { permissionType: 'admin' });
      return permissions;
    }

    if (task.creator_id === user.id) {
      Object.assign(permissions, DEFAULT_PERMISSIONS.creator, { permissionType: 'creator' });
      return permissions;
    }

    if (task.assignee_id === user.id) {
      Object.assign(permissions, DEFAULT_PERMISSIONS.assignee, { permissionType: 'assignee' });
      return permissions;
    }

    if (projectMember) {
      const pmRole = projectMember.role;

      if (pmRole === 'manager' || pmRole === 'owner') {
        Object.assign(permissions, DEFAULT_PERMISSIONS.project_manager, {
          permissionType: 'project_manager'
        });
      } else {
        Object.assign(permissions, DEFAULT_PERMISSIONS.member, {
          permissionType: 'member'
        });
      }
    }

    return permissions;
  }

  static async checkTaskPermission(taskId, userId, permissionType) {
    const permissions = await this.getTaskPermissions(taskId, userId);
    return permissions[permissionType] === true;
  }

  static async checkFieldPermission(organizationId, resourceType, fieldName, userRole, action = 'view') {
    const cacheKey = `field_perm:${organizationId}:${resourceType}:${fieldName}:${userRole}:${action}`;

    const cached = globalCache.localCache.get(cacheKey);
    if (cached !== undefined) {
      return cached;
    }

    const fieldPermission = await FieldPermission.findOne({
      where: {
        organization_id: organizationId,
        resource_type: resourceType,
        field_name: fieldName
      }
    });

    let hasPermission = true;

    if (fieldPermission) {
      if (action === 'view') {
        const visibleRoles = fieldPermission.visible_roles || [];
        hasPermission = visibleRoles.length === 0 || visibleRoles.includes(userRole);
      } else if (action === 'edit') {
        const editableRoles = fieldPermission.editable_roles || [];
        hasPermission = editableRoles.includes(userRole);
      }
    }

    globalCache.localCache.set(cacheKey, hasPermission, 300);
    return hasPermission;
  }

  static async setFieldPermission(organizationId, config, userId) {
    const { resource_type, field_name, field_label, visible_roles, editable_roles, is_required } = config;

    const [permission, created] = await FieldPermission.findOrCreate({
      where: {
        organization_id: organizationId,
        resource_type,
        field_name
      },
      defaults: {
        organization_id: organizationId,
        resource_type,
        field_name,
        field_label,
        visible_roles,
        editable_roles,
        is_required
      }
    });

    if (!created) {
      await permission.update({
        field_label,
        visible_roles,
        editable_roles,
        is_required
      });
    }

    const cachePattern = `field_perm:${organizationId}:${resource_type}:${field_name}:`;
    const keys = globalCache.localCache.keys();
    for (const key of keys) {
      if (key.startsWith(cachePattern)) {
        globalCache.localCache.del(key);
      }
    }

    this.logAudit({
      organizationId,
      userId,
      action: created ? 'field_permission_created' : 'field_permission_updated',
      resourceType: 'field_permission',
      resourceId: permission.id,
      newValues: permission.toJSON()
    });

    return permission;
  }

  static async setTaskPermission(taskId, targetUserId, config, userId) {
    const { permission_type, permissions } = config;

    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const [taskPermission, created] = await TaskPermission.findOrCreate({
      where: {
        task_id: taskId,
        user_id: targetUserId
      },
      defaults: {
        task_id: taskId,
        user_id: targetUserId,
        permission_type,
        permissions,
        granted_by: userId
      }
    });

    if (!created) {
      await taskPermission.update({
        permission_type,
        permissions
      });
    }

    const cacheKey = `task_perm:${taskId}:${targetUserId}`;
    globalCache.localCache.del(cacheKey);

    this.logAudit({
      organizationId: userId,
      userId,
      action: created ? 'task_permission_created' : 'task_permission_updated',
      resourceType: 'task_permission',
      resourceId: taskPermission.id,
      newValues: taskPermission.toJSON()
    });

    return taskPermission;
  }

  static async removeTaskPermission(taskId, targetUserId, userId) {
    const result = await TaskPermission.destroy({
      where: {
        task_id: taskId,
        user_id: targetUserId
      }
    });

    const cacheKey = `task_perm:${taskId}:${targetUserId}`;
    globalCache.localCache.del(cacheKey);

    this.logAudit({
      organizationId: userId,
      userId,
      action: 'task_permission_deleted',
      resourceType: 'task_permission',
      resourceId: taskId,
      oldValues: { targetUserId }
    });

    return { success: true, deleted: result };
  }

  static async addFollower(taskId, targetUserId, userId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const [follower, created] = await TaskPermission.findOrCreate({
      where: {
        task_id: taskId,
        user_id: targetUserId,
        permission_type: 'follower'
      },
      defaults: {
        task_id: taskId,
        user_id: targetUserId,
        permission_type: 'follower',
        permissions: DEFAULT_PERMISSIONS.follower,
        granted_by: userId
      }
    });

    const cacheKey = `task_perm:${taskId}:${targetUserId}`;
    globalCache.localCache.del(cacheKey);

    this.logAudit({
      organizationId: userId,
      userId,
      action: 'task_follower_added',
      resourceType: 'task',
      resourceId: taskId,
      newValues: { followerId: targetUserId }
    });

    return follower;
  }

  static async removeFollower(taskId, targetUserId, userId) {
    const result = await TaskPermission.destroy({
      where: {
        task_id: taskId,
        user_id: targetUserId,
        permission_type: 'follower'
      }
    });

    const cacheKey = `task_perm:${taskId}:${targetUserId}`;
    globalCache.localCache.del(cacheKey);

    this.logAudit({
      organizationId: userId,
      userId,
      action: 'task_follower_removed',
      resourceType: 'task',
      resourceId: taskId,
      oldValues: { followerId: targetUserId }
    });

    return { success: true, deleted: result };
  }

  static async getTaskFollowers(taskId) {
    const followers = await TaskPermission.findAll({
      where: {
        task_id: taskId,
        permission_type: 'follower'
      },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
    });

    return followers.map(f => ({
      id: f.user_id,
      name: f.user?.name,
      email: f.user?.email,
      followedAt: f.created_at
    }));
  }

  static async invalidateTaskPermissions(taskId) {
    const keys = globalCache.localCache.keys();
    const pattern = `task_perm:${taskId}:`;

    let invalidated = 0;
    for (const key of keys) {
      if (key.startsWith(pattern)) {
        globalCache.localCache.del(key);
        invalidated++;
      }
    }

    logger.debug(`[PermissionServiceV2] Invalidated ${invalidated} permission caches for task ${taskId}`);
    return invalidated;
  }

  static async getAuditLogs(organizationId, filters = {}) {
    const { AuditLog } = require('../models');
    const { Op } = require('sequelize');

    const {
      userId,
      action,
      resourceType,
      resourceId,
      startDate,
      endDate,
      page = 1,
      limit = 20
    } = filters;

    const where = { organization_id: organizationId };

    if (userId) where.user_id = userId;
    if (action) where.action = action;
    if (resourceType) where.resource_type = resourceType;
    if (resourceId) where.resource_id = resourceId;

    if (startDate || endDate) {
      where.created_at = {};
      if (startDate) where.created_at[Op.gte] = new Date(startDate);
      if (endDate) where.created_at[Op.lte] = new Date(endDate);
    }

    const offset = (page - 1) * limit;

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      limit,
      offset,
      order: [['created_at', 'DESC']],
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
    });

    return {
      logs: rows,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  }

  static async getAuditLogDetail(logId, organizationId) {
    const { AuditLog } = require('../models');

    const log = await AuditLog.findOne({
      where: { id: logId, organization_id: organizationId },
      include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }]
    });

    if (!log) {
      throw new AppError('LOG_NOT_FOUND', '审计日志不存在', 404);
    }

    return log;
  }
}

module.exports = PermissionServiceV2;
