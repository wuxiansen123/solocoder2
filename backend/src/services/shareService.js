const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcryptjs');
const { DashboardShare, Dashboard, DashboardPermission, User } = require('../models');
const logger = require('../utils/logger');

const generateShareToken = () => {
  return uuidv4().replace(/-/g, '') + Date.now().toString(36);
};

const createShare = async (dashboardId, options, userId) => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const permission = await DashboardPermission.findOne({
      where: { dashboardId, userId, permissionLevel: 'admin' },
    });
    if (!permission) {
      throw { statusCode: 403, message: 'Admin permission required' };
    }
  }

  const share = await DashboardShare.create({
    dashboardId,
    shareToken: generateShareToken(),
    passwordHash: options.password ? await bcrypt.hash(options.password, 10) : null,
    expiresAt: options.expiresAt ? new Date(options.expiresAt) : null,
    allowedDomains: options.allowedDomains || [],
    createdBy: userId,
  });

  logger.info(`Share created for dashboard ${dashboardId} by user ${userId}`);

  return share;
};

const getShare = async (shareToken) => {
  const share = await DashboardShare.findOne({
    where: { shareToken, isActive: true },
    include: [
      {
        model: Dashboard,
        as: 'dashboard',
        include: [
          {
            model: require('../models').Chart,
            as: 'charts',
            where: { deletedAt: null },
            required: false,
          },
        ],
      },
    ],
  });

  if (!share) {
    throw { statusCode: 404, message: 'Share not found' };
  }

  if (share.expiresAt && new Date() > share.expiresAt) {
    throw { statusCode: 410, message: 'Share has expired' };
  }

  return share;
};

const validateShareAccess = async (shareToken, password, origin) => {
  const share = await getShare(shareToken);

  if (share.passwordHash) {
    if (!password) {
      throw { statusCode: 401, message: 'Password required', requiresPassword: true };
    }

    const isValid = await bcrypt.compare(password, share.passwordHash);
    if (!isValid) {
      throw { statusCode: 401, message: 'Invalid password' };
    }
  }

  if (share.allowedDomains && share.allowedDomains.length > 0 && origin) {
    try {
      const originUrl = new URL(origin);
      const originDomain = originUrl.hostname;
      const isAllowed = share.allowedDomains.some(domain => 
        originDomain === domain || originDomain.endsWith('.' + domain)
      );
      if (!isAllowed) {
        throw { statusCode: 403, message: 'Domain not allowed' };
      }
    } catch {
      throw { statusCode: 403, message: 'Invalid origin' };
    }
  }

  share.viewsCount = (share.viewsCount || 0) + 1;
  share.lastViewedAt = new Date();
  await share.save();

  return {
    dashboard: share.dashboard,
    expiresAt: share.expiresAt,
  };
};

const revokeShare = async (shareId, userId) => {
  const share = await DashboardShare.findByPk(shareId, {
    include: [{ model: Dashboard, as: 'dashboard' }],
  });

  if (!share) {
    throw { statusCode: 404, message: 'Share not found' };
  }

  if (share.dashboard.createdBy !== userId && share.createdBy !== userId) {
    throw { statusCode: 403, message: 'Permission denied' };
  }

  share.isActive = false;
  await share.save();

  logger.info(`Share ${shareId} revoked by user ${userId}`);

  return { success: true };
};

const getDashboardShares = async (dashboardId, userId) => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const permission = await DashboardPermission.findOne({
      where: { dashboardId, userId, permissionLevel: 'admin' },
    });
    if (!permission) {
      throw { statusCode: 403, message: 'Admin permission required' };
    }
  }

  return DashboardShare.findAll({
    where: { dashboardId },
    order: [['createdAt', 'DESC']],
  });
};

const setPermission = async (dashboardId, targetUserId, permissionLevel, userId) => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const permission = await DashboardPermission.findOne({
      where: { dashboardId, userId, permissionLevel: 'admin' },
    });
    if (!permission) {
      throw { statusCode: 403, message: 'Admin permission required' };
    }
  }

  if (targetUserId === dashboard.createdBy) {
    throw { statusCode: 400, message: 'Cannot modify owner permission' };
  }

  const targetUser = await User.findByPk(targetUserId);
  if (!targetUser) {
    throw { statusCode: 404, message: 'Target user not found' };
  }

  const [permission] = await DashboardPermission.upsert(
    {
      dashboardId,
      userId: targetUserId,
      permissionLevel,
    },
    { returning: true }
  );

  logger.info(`Permission set for dashboard ${dashboardId}, user ${targetUserId}: ${permissionLevel}`);

  return permission;
};

const removePermission = async (dashboardId, targetUserId, userId) => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const permission = await DashboardPermission.findOne({
      where: { dashboardId, userId, permissionLevel: 'admin' },
    });
    if (!permission) {
      throw { statusCode: 403, message: 'Admin permission required' };
    }
  }

  await DashboardPermission.destroy({
    where: { dashboardId, userId: targetUserId },
  });

  logger.info(`Permission removed for dashboard ${dashboardId}, user ${targetUserId}`);

  return { success: true };
};

const getPermissions = async (dashboardId, userId) => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const permission = await DashboardPermission.findOne({
      where: { dashboardId, userId, permissionLevel: 'admin' },
    });
    if (!permission) {
      throw { statusCode: 403, message: 'Admin permission required' };
    }
  }

  const permissions = await DashboardPermission.findAll({
    where: { dashboardId },
    include: [{ model: User, as: 'user', attributes: ['id', 'name', 'email'] }],
  });

  return permissions;
};

const generateIframeCode = (shareToken, baseUrl) => {
  const shareUrl = `${baseUrl}/share/${shareToken}`;
  return `<iframe src="${shareUrl}" width="100%" height="600" frameborder="0" allowfullscreen></iframe>`;
};

module.exports = {
  createShare,
  getShare,
  validateShareAccess,
  revokeShare,
  getDashboardShares,
  setPermission,
  removePermission,
  getPermissions,
  generateIframeCode,
};
