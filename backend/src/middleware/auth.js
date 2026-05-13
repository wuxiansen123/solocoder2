const jwt = require('jsonwebtoken');
const { User } = require('../models');
const { AppError } = require('./errorHandler');
const config = require('../config');

const protect = async (req, res, next) => {
  try {
    let token;
    if (
      req.headers.authorization &&
      req.headers.authorization.startsWith('Bearer')
    ) {
      token = req.headers.authorization.split(' ')[1];
    }

    if (!token) {
      return next(new AppError('Not authorized to access this route', 401));
    }

    const decoded = jwt.verify(token, config.jwt.accessTokenSecret);

    const user = await User.findByPk(decoded.id);

    if (!user) {
      return next(new AppError('User not found', 401));
    }

    if (!user.isActive) {
      return next(new AppError('User account is disabled', 401));
    }

    req.user = user;
    next();
  } catch (err) {
    return next(new AppError('Not authorized to access this route', 401));
  }
};

const requireRole = (allowedRoles) => {
  return (req, res, next) => {
    const { teamRole } = req;
    if (!teamRole || !allowedRoles.includes(teamRole)) {
      return next(
        new AppError('Insufficient permissions to perform this action', 403)
      );
    }
    next();
  };
};

module.exports = {
  protect,
  requireRole,
};
