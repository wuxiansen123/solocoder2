const logger = require('../utils/logger');

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.statusCode = statusCode;
    this.code = code;
    this.isOperational = true;
  }
}

const errorHandler = (err, req, res, next) => {
  let error = { ...err };
  error.message = err.message;

  logger.error('API 错误:', {
    message: err.message,
    stack: err.stack,
    path: req.path,
    method: req.method,
    user: req.user?.id
  });

  if (err.name === 'ValidationError') {
    const errors = Object.values(err.errors).map(e => e.message);
    error = new AppError('数据验证失败: ' + errors.join(', '), 400, 'VALIDATION_ERROR');
  }

  if (err.name === 'SequelizeUniqueConstraintError') {
    const field = err.errors?.[0]?.path || 'record';
    error = new AppError(`${field} 已存在`, 409, 'DUPLICATE_RECORD');
  }

  if (err.name === 'JsonWebTokenError') {
    error = new AppError('无效的 token', 401, 'INVALID_TOKEN');
  }

  if (err.name === 'TokenExpiredError') {
    error = new AppError('Token 已过期', 401, 'TOKEN_EXPIRED');
  }

  if (err.isJoi) {
    const errors = err.details.map(d => d.message);
    error = new AppError('请求参数验证失败: ' + errors.join(', '), 400, 'REQUEST_VALIDATION_ERROR');
  }

  const statusCode = error.statusCode || 500;
  const code = error.code || 'INTERNAL_ERROR';
  const message = error.isOperational ? error.message : '服务器内部错误';

  res.status(statusCode).json({
    success: false,
    message,
    code,
    data: null,
    errors: error.details || null
  });
};

const notFoundHandler = (req, res) => {
  res.status(404).json({
    success: false,
    message: '请求的资源不存在',
    code: 'NOT_FOUND',
    data: null
  });
};

module.exports = {
  AppError,
  errorHandler,
  notFoundHandler
};
