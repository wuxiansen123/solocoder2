const { createLogger, format, transports } = require('winston');
const path = require('path');
const config = require('../config');

const logFormat = format.combine(
  format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  format.errors({ stack: true }),
  format.splat(),
  format.json()
);

const consoleFormat = format.combine(
  format.colorize(),
  format.timestamp({ format: 'YYYY-MM-DD HH:mm:ss' }),
  format.printf(info => {
    return `${info.timestamp} [${info.level}]: ${info.message}` + 
           (info.stack ? `\n${info.stack}` : '');
  })
);

const logger = createLogger({
  level: config.log.level,
  format: logFormat,
  defaultMeta: { service: 'project-management-platform' },
  transports: [
    new transports.File({
      filename: path.join('logs', 'error.log'),
      level: 'error',
      maxsize: 5242880,
      maxFiles: 5
    }),
    new transports.File({
      filename: path.join('logs', 'combined.log'),
      maxsize: 5242880,
      maxFiles: 5
    })
  ]
});

if (config.app.env !== 'production') {
  logger.add(new transports.Console({
    format: consoleFormat
  }));
}

logger.stream = {
  write: (message) => {
    logger.info(message.trim());
  }
};

module.exports = logger;
