const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const config = require('../config');
const { cacheClient } = require('../config/redis');
const { AppError } = require('./errorHandler');
const logger = require('../utils/logger');

const verifyToken = promisify(jwt.verify);

const authMiddleware = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    } else if (req.cookies?.jwt) {
      token = req.cookies.jwt;
    }

    if (!token) {
      return next(new AppError('请提供有效的认证 token', 401, 'UNAUTHORIZED'));
    }

    const decoded = await verifyToken(token, config.jwt.secret);
    
    const user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role,
      organizationId: decoded.organization_id
    };

    req.user = user;
    next();
  } catch (error) {
    logger.error('认证失败:', error.message);
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return next(new AppError('Token 无效或已过期', 401, 'TOKEN_ERROR'));
    }
    next(error);
  }
};

const requireRole = (...roles) => {
  return (req, res, next) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return next(new AppError('权限不足', 403, 'FORBIDDEN'));
    }
    next();
  };
};

const requireAdmin = requireRole('admin');
const requireProjectManager = requireRole('admin', 'project_manager');
const requireMember = requireRole('admin', 'project_manager', 'member');

const checkPermission = async (userId, permissionCode) => {
  const cacheKey = `permissions:user:${userId}`;
  let permissions = await cacheClient.get(cacheKey);
  
  if (!permissions) {
    const { User, Permission, RolePermission } = require('../models');
    
    const user = await User.findByPk(userId);
    if (!user) return false;
    
    const rolePermissions = await RolePermission.findAll({
      where: { role: user.role },
      include: [{ model: Permission, as: 'permission' }]
    });
    
    permissions = rolePermissions.map(rp => rp.permission.code);
    await cacheClient.set(cacheKey, permissions, config.cache.userPermissionsTTL);
  }
  
  return permissions.includes(permissionCode);
};

const requirePermission = (permissionCode) => {
  return async (req, res, next) => {
    try {
      const hasPermission = await checkPermission(req.user.id, permissionCode);
      if (!hasPermission) {
        return next(new AppError('权限不足', 403, 'FORBIDDEN'));
      }
      next();
    } catch (error) {
      next(error);
    }
  };
};

const invalidatePermissionsCache = async (userId) => {
  await cacheClient.del(`permissions:user:${userId}`);
};

const isProjectMember = async (projectId, userId) => {
  const { ProjectMember } = require('../models');
  const member = await ProjectMember.findOne({
    where: { project_id: projectId, user_id: userId }
  });
  return !!member;
};

const isProjectOwnerOrManager = async (projectId, userId) => {
  const { ProjectMember } = require('../models');
  const member = await ProjectMember.findOne({
    where: { 
      project_id: projectId, 
      user_id: userId,
      role: ['owner', 'manager']
    }
  });
  return !!member;
};

module.exports = {
  authMiddleware,
  requireRole,
  requireAdmin,
  requireProjectManager,
  requireMember,
  requirePermission,
  checkPermission,
  invalidatePermissionsCache,
  isProjectMember,
  isProjectOwnerOrManager
};
