const {
  Task,
  User,
  ProjectMember,
  TaskPermission,
  FieldPermission,
  AuditLog,
  TaskComment
} = require('../models');
const logger = require('../utils/logger');
const { cacheClient } = require('../config/redis');
const AppError = require('../middleware/errorHandler').AppError;

const CACHE_TTL = 300;

const PERMISSION_TYPES = {
  VIEW: 'view',
  COMMENT: 'comment',
  EDIT: 'edit',
  CHANGE_STATUS: 'change_status',
  DELETE: 'delete',
  ASSIGN: 'assign'
};

const DEFAULT_PERMISSIONS = {
  creator: {
    view: true,
    comment: true,
    edit: true,
    change_status: true,
    delete: true
  },
  assignee: {
    view: true,
    comment: true,
    edit: false,
    change_status: true,
    delete: false
  },
  follower: {
    view: true,
    comment: true,
    edit: false,
    change_status: false,
    delete: false
  },
  member: {
    view: true,
    comment: true,
    edit: false,
    change_status: false,
    delete: false
  },
  project_manager: {
    view: true,
    comment: true,
    edit: true,
    change_status: true,
    delete: true
  },
  admin: {
    view: true,
    comment: true,
    edit: true,
    change_status: true,
    delete: true
  }
};

class PermissionService {
  static async getTaskPermissions(taskId, userId) {
    const cacheKey = `task_permissions:${taskId}:${userId}`;
    
    if (cacheClient) {
      try {
        const cached = await cacheClient.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (e) {}
    }

    const task = await Task.findByPk(taskId, {
      include: [
        { model: User, as: 'creator' },
        { model: User, as: 'assignee' }
      ]
    });

    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const user = await User.findByPk(userId);
    const projectMember = await ProjectMember.findOne({
      where: { project_id: task.project_id, user_id: userId }
    });

    const permissions = await this.calculateTaskPermissions(
      task,
      user,
      projectMember
    );

    if (cacheClient) {
      try {
        await cacheClient.set(cacheKey, JSON.stringify(permissions), { EX: CACHE_TTL });
      } catch (e) {}
    }

    return permissions;
  }

  static async calculateTaskPermissions(task, user, projectMember) {
    let role = 'member';
    let permissionType = 'member';

    if (user?.role === 'admin') {
      role = 'admin';
      permissionType = 'admin';
    } else if (projectMember?.role === 'owner' || projectMember?.role === 'manager') {
      role = 'project_manager';
      permissionType = 'project_manager';
    }

    if (task.creator_id === user.id) {
      permissionType = 'creator';
    } else if (task.assignee_id === user.id) {
      permissionType = 'assignee';
    }

    const customPermissions = await TaskPermission.findOne({
      where: { task_id: task.id, user_id: user.id }
    });

    if (customPermissions) {
      return {
        ...DEFAULT_PERMISSIONS[permissionType],
        ...customPermissions.permissions,
        role,
        permissionType: customPermissions.permission_type
      };
    }

    const followerPermission = await TaskPermission.findOne({
      where: { task_id: task.id, user_id: user.id, permission_type: 'follower' }
    });

    if (followerPermission) {
      permissionType = 'follower';
    }

    return {
      ...DEFAULT_PERMISSIONS[permissionType],
      role,
      permissionType
    };
  }

  static async checkTaskPermission(taskId, userId, permission) {
    const permissions = await this.getTaskPermissions(taskId, userId);
    return permissions[permission] === true;
  }

  static async requireTaskPermission(taskId, userId, permission) {
    const hasPermission = await this.checkTaskPermission(taskId, userId, permission);
    
    if (!hasPermission) {
      throw new AppError(
        'PERMISSION_DENIED',
        `无权限执行此操作，需要 ${permission} 权限`,
        403
      );
    }

    return true;
  }

  static async setTaskPermission(taskId, userId, data, currentUserId) {
    const { permission_type: permissionType, permissions } = data;

    if (!permissionType || !['creator', 'assignee', 'follower', 'custom'].includes(permissionType)) {
      throw new AppError('INVALID_PERMISSION_TYPE', '无效的权限类型', 400);
    }

    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const currentPermissions = await this.getTaskPermissions(taskId, currentUserId);
    if (!currentPermissions.edit && !currentPermissions.delete) {
      throw new AppError('PERMISSION_DENIED', '无权限修改任务权限', 403);
    }

    let taskPermission = await TaskPermission.findOne({
      where: { task_id: taskId, user_id: userId, permission_type: permissionType }
    });

    if (!taskPermission) {
      taskPermission = await TaskPermission.create({
        task_id: taskId,
        user_id: userId,
        permission_type: permissionType,
        permissions: permissions || DEFAULT_PERMISSIONS[permissionType]
      });
    } else if (permissions) {
      taskPermission.permissions = {
        ...taskPermission.permissions,
        ...permissions
      };
      await taskPermission.save();
    }

    await this.invalidateTaskPermissionCache(taskId, userId);

    return taskPermission;
  }

  static async removeTaskPermission(taskId, userId, currentUserId) {
    const currentPermissions = await this.getTaskPermissions(taskId, currentUserId);
    if (!currentPermissions.edit && !currentPermissions.delete) {
      throw new AppError('PERMISSION_DENIED', '无权限修改任务权限', 403);
    }

    const deleted = await TaskPermission.destroy({
      where: { task_id: taskId, user_id: userId }
    });

    await this.invalidateTaskPermissionCache(taskId, userId);

    return { success: deleted > 0 };
  }

  static async addFollower(taskId, userId, currentUserId) {
    const task = await Task.findByPk(taskId);
    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const existing = await TaskPermission.findOne({
      where: { task_id: taskId, user_id: userId, permission_type: 'follower' }
    });

    if (existing) {
      throw new AppError('ALREADY_FOLLOWING', '已经是关注者', 409);
    }

    const taskPermission = await TaskPermission.create({
      task_id: taskId,
      user_id: userId,
      permission_type: 'follower',
      permissions: DEFAULT_PERMISSIONS.follower
    });

    await this.invalidateTaskPermissionCache(taskId, userId);

    return taskPermission;
  }

  static async removeFollower(taskId, userId, currentUserId) {
    const currentPermissions = await this.getTaskPermissions(taskId, currentUserId);
    if (!currentPermissions.edit && userId !== currentUserId) {
      throw new AppError('PERMISSION_DENIED', '无权限取消关注', 403);
    }

    const deleted = await TaskPermission.destroy({
      where: { task_id: taskId, user_id: userId, permission_type: 'follower' }
    });

    await this.invalidateTaskPermissionCache(taskId, userId);

    return { success: deleted > 0 };
  }

  static async getTaskFollowers(taskId) {
    const followers = await TaskPermission.findAll({
      where: { task_id: taskId, permission_type: 'follower' },
      include: [{ model: User, as: 'user' }]
    });

    return followers;
  }

  static async getFieldPermissions(organizationId, resourceType = 'task') {
    const cacheKey = `field_permissions:${organizationId}:${resourceType}`;

    if (cacheClient) {
      try {
        const cached = await cacheClient.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (e) {}
    }

    const permissions = await FieldPermission.findAll({
      where: { organization_id: organizationId, resource_type: resourceType },
      order: [['created_at', 'ASC']]
    });

    const result = permissions.map(p => ({
      field_name: p.field_name,
      field_label: p.field_label,
      visible_roles: p.visible_roles,
      editable_roles: p.editable_roles,
      is_required: p.is_required,
      is_system: p.is_system
    }));

    if (cacheClient) {
      try {
        await cacheClient.set(cacheKey, JSON.stringify(result), { EX: CACHE_TTL * 2 });
      } catch (e) {}
    }

    return result;
  }

  static async checkFieldPermission(organizationId, resourceType, fieldName, userRole, action = 'view') {
    const fieldPermissions = await this.getFieldPermissions(organizationId, resourceType);
    const field = fieldPermissions.find(f => f.field_name === fieldName);

    if (!field) {
      return true;
    }

    if (action === 'view') {
      return field.visible_roles.includes(userRole);
    }

    if (action === 'edit') {
      return field.editable_roles.includes(userRole);
    }

    return false;
  }

  static async filterFieldsByPermission(data, organizationId, resourceType, userRole, action = 'view') {
    const fieldPermissions = await this.getFieldPermissions(organizationId, resourceType);
    const result = { ...data };

    for (const field of fieldPermissions) {
      const hasPermission = action === 'view'
        ? field.visible_roles.includes(userRole)
        : field.editable_roles.includes(userRole);

      if (!hasPermission && result[field.field_name] !== undefined) {
        delete result[field.field_name];
      }
    }

    return result;
  }

  static async setFieldPermission(organizationId, data, userId) {
    const { resource_type: resourceType, field_name: fieldName, field_label: fieldLabel, visible_roles: visibleRoles, editable_roles: editableRoles, is_required: isRequired } = data;

    const [fieldPermission, created] = await FieldPermission.upsert(
      {
        organization_id: organizationId,
        resource_type: resourceType,
        field_name: fieldName,
        field_label: fieldLabel,
        visible_roles: visibleRoles,
        editable_roles: editableRoles,
        is_required: isRequired,
        is_system: false
      },
      { returning: true }
    );

    await this.invalidateFieldPermissionCache(organizationId, resourceType);

    await this.logAudit({
      organizationId,
      userId,
      action: created ? 'field_permission_created' : 'field_permission_updated',
      resourceType: 'field_permission',
      resourceId: fieldPermission.id,
      newValues: {
        field_name: fieldName,
        visible_roles: visibleRoles,
        editable_roles: editableRoles
      }
    });

    return fieldPermission;
  }

  static async invalidateTaskPermissionCache(taskId, userId) {
    if (cacheClient) {
      try {
        await cacheClient.del(`task_permissions:${taskId}:${userId}`);
      } catch (e) {
        logger.warn('清除任务权限缓存失败:', e.message);
      }
    }
  }

  static async invalidateFieldPermissionCache(organizationId, resourceType) {
    if (cacheClient) {
      try {
        await cacheClient.del(`field_permissions:${organizationId}:${resourceType}`);
      } catch (e) {
        logger.warn('清除字段权限缓存失败:', e.message);
      }
    }
  }

  static async logAudit(options) {
    const {
      organizationId,
      userId,
      action,
      resourceType,
      resourceId,
      oldValues,
      newValues,
      ipAddress,
      userAgent,
      requestId
    } = options;

    try {
      await AuditLog.create({
        organization_id: organizationId,
        user_id: userId,
        action,
        resource_type: resourceType,
        resource_id: resourceId,
        old_values: oldValues,
        new_values: newValues,
        ip_address: ipAddress,
        user_agent: userAgent,
        request_id: requestId
      });
    } catch (error) {
      logger.error('记录审计日志失败:', error);
    }
  }

  static async getAuditLogs(organizationId, filters = {}) {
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

    const offset = (page - 1) * limit;
    const where = { organization_id: organizationId };

    if (userId) where.user_id = userId;
    if (action) where.action = action;
    if (resourceType) where.resource_type = resourceType;
    if (resourceId) where.resource_id = resourceId;

    const Op = require('sequelize').Op;
    if (startDate || endDate) {
      where.created_at = {};
      if (startDate) where.created_at[Op.gte] = new Date(startDate);
      if (endDate) where.created_at[Op.lte] = new Date(endDate);
    }

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'username'] }
      ],
      order: [['created_at', 'DESC']],
      limit,
      offset
    });

    return {
      logs: rows,
      pagination: {
        page,
        limit,
        total: count,
        pages: Math.ceil(count / limit)
      }
    };
  }

  static async getAuditLogDetail(logId, organizationId) {
    const log = await AuditLog.findOne({
      where: { id: logId, organization_id: organizationId },
      include: [
        { model: User, as: 'user', attributes: ['id', 'name', 'username'] }
      ]
    });

    if (!log) {
      throw new AppError('LOG_NOT_FOUND', '审计日志不存在', 404);
    }

    return log;
  }
}

module.exports = PermissionService;
