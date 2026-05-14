const shareService = require('../services/shareService');
const logger = require('../utils/logger');

const createShare = async (req, res, next) => {
  try {
    const share = await shareService.createShare(
      req.params.dashboardId,
      req.body,
      req.user.id
    );

    const iframeCode = shareService.generateIframeCode(
      share.shareToken,
      req.protocol + '://' + req.get('host')
    );

    res.status(201).json({
      ...share.toJSON(),
      shareUrl: `${req.protocol}://${req.get('host')}/share/${share.shareToken}`,
      iframeCode,
    });
  } catch (error) {
    next(error);
  }
};

const getDashboardShares = async (req, res, next) => {
  try {
    const shares = await shareService.getDashboardShares(req.params.dashboardId, req.user.id);
    res.json(shares);
  } catch (error) {
    next(error);
  }
};

const revokeShare = async (req, res, next) => {
  try {
    await shareService.revokeShare(req.params.shareId, req.user.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

const accessShare = async (req, res, next) => {
  try {
    const { password } = req.body || {};
    const result = await shareService.validateShareAccess(
      req.params.shareToken,
      password,
      req.get('origin')
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const setPermission = async (req, res, next) => {
  try {
    const permission = await shareService.setPermission(
      req.params.dashboardId,
      req.body.userId,
      req.body.permissionLevel,
      req.user.id
    );
    res.json(permission);
  } catch (error) {
    next(error);
  }
};

const removePermission = async (req, res, next) => {
  try {
    await shareService.removePermission(
      req.params.dashboardId,
      req.params.userId,
      req.user.id
    );
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

const getPermissions = async (req, res, next) => {
  try {
    const permissions = await shareService.getPermissions(req.params.dashboardId, req.user.id);
    res.json(permissions);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  createShare,
  getDashboardShares,
  revokeShare,
  accessShare,
  setPermission,
  removePermission,
  getPermissions,
};
