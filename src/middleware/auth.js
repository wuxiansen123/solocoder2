const jwt = require('jsonwebtoken');
const { promisify } = require('util');
const config = require('../config');
const { AppError } = require('./errorHandler');

const verifyToken = promisify(jwt.verify);

const authMiddleware = async (req, res, next) => {
  try {
    let token;
    if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next(new AppError('请提供有效的认证 token', 401, 'UNAUTHORIZED'));
    }

    const decoded = await verifyToken(token, config.jwt.secret);
    req.user = {
      id: decoded.id,
      email: decoded.email,
      role: decoded.role
    };

    next();
  } catch (error) {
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
const requireFinance = requireRole('finance', 'admin');

module.exports = {
  authMiddleware,
  requireRole,
  requireAdmin,
  requireFinance
};
