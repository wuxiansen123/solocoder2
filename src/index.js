const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');

const config = require('./config');
const logger = require('./utils/logger');
const routes = require('./routes');
const { errorHandler, notFoundHandler } = require('./middleware/errorHandler');
const { testConnection, syncDatabase } = require('./config/database');
const { connectRedis } = require('./config/redis');
const { connectRabbitMQ } = require('./config/rabbitmq');
const { specs } = require('./config/swagger');

const app = express();

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' }
}));

app.use(cors({
  origin: true,
  credentials: true
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false
});

app.use('/api', limiter);

app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`${req.method} ${req.path} ${res.statusCode} - ${duration}ms`);
  });
  next();
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(specs, {
  explorer: true,
  customCss: '.swagger-ui .topbar { display: none }',
  customSiteTitle: '企业级项目管理平台 API 文档'
}));

app.get('/api-docs.json', (req, res) => {
  res.setHeader('Content-Type', 'application/json');
  res.send(specs);
});

app.use(config.app.apiPrefix, routes);

app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  try {
    logger.info('正在初始化服务...');

    await testConnection();
    logger.info('✓ 数据库连接成功');

    try {
      await connectRedis();
      logger.info('✓ Redis 连接成功');
    } catch (redisError) {
      logger.warn('Redis 连接失败，将继续启动应用:', redisError.message);
    }

    try {
      await connectRabbitMQ();
      logger.info('✓ RabbitMQ 连接成功');
    } catch (rabbitError) {
      logger.warn('RabbitMQ 连接失败，将继续启动应用:', rabbitError.message);
    }

    const server = app.listen(config.app.port, () => {
      logger.info(`==================================`);
      logger.info(`🚀 服务已启动`);
      logger.info(`📝 环境: ${config.app.env}`);
      logger.info(`🌐 端口: ${config.app.port}`);
      logger.info(`🔗 API 前缀: ${config.app.apiPrefix}`);
      logger.info(`==================================`);
    });

    const gracefulShutdown = async (signal) => {
      logger.info(`\n收到 ${signal} 信号，正在优雅关闭...`);
      
      server.close(async () => {
        logger.info('HTTP 服务器已关闭');
        
        const { disconnectRedis } = require('./config/redis');
        const { closeRabbitMQ } = require('./config/rabbitmq');
        
        try {
          await disconnectRedis();
          logger.info('Redis 连接已关闭');
        } catch (e) {
          logger.warn('关闭 Redis 连接时出错:', e.message);
        }
        
        try {
          await closeRabbitMQ();
          logger.info('RabbitMQ 连接已关闭');
        } catch (e) {
          logger.warn('关闭 RabbitMQ 连接时出错:', e.message);
        }
        
        process.exit(0);
      });
    };

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));

    process.on('uncaughtException', (err) => {
      logger.error('未捕获的异常:', err);
      process.exit(1);
    });

    process.on('unhandledRejection', (reason, promise) => {
      logger.error('未处理的 Promise 拒绝:', reason);
    });

  } catch (error) {
    logger.error('启动服务失败:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;
