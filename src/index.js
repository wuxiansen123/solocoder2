const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const swaggerUi = require('swagger-ui-express');

const config = require('./config');
const logger = require('./utils/logger');
const swaggerSpec = require('./config/swagger');
const { testConnection } = require('./config/database');
const { connectRedis } = require('./config/redis');
const { connectRabbitMQ } = require('./config/rabbitmq');
const { errorHandler, notFoundHandler } = require('./middleware');

const membershipTierRoutes = require('./routes/membershipTierRoutes');
const subscriptionRoutes = require('./routes/subscriptionRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const invoiceRoutes = require('./routes/invoiceRoutes');
const couponRoutes = require('./routes/couponRoutes');
const promotionRoutes = require('./routes/promotionRoutes');
const upgradeRecommendationRoutes = require('./routes/upgradeRecommendationRoutes');
const dynamicPricingRoutes = require('./routes/dynamicPricingRoutes');

const app = express();

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", 'data:', 'https:'],
    }
  },
  crossOriginEmbedderPolicy: false
}));
app.use(cors());
app.use('/api/v1/payments/webhook/stripe', express.raw({ type: 'application/json' }));
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: {
    success: false,
    message: '请求过于频繁，请稍后再试'
  }
});

app.use('/api/', apiLimiter);

app.get('/health', (req, res) => {
  res.status(200).json({
    success: true,
    message: '服务运行正常',
    timestamp: new Date().toISOString(),
    uptime: process.uptime()
  });
});

app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));

const apiPrefix = config.app.apiPrefix;

app.use(`${apiPrefix}/membership-tiers`, membershipTierRoutes);
app.use(`${apiPrefix}/subscriptions`, subscriptionRoutes);
app.use(`${apiPrefix}/payments`, paymentRoutes);
app.use(`${apiPrefix}/invoices`, invoiceRoutes);
app.use(`${apiPrefix}/coupons`, couponRoutes);
app.use(`${apiPrefix}/promotions`, promotionRoutes);
app.use(`${apiPrefix}/tier-change`, upgradeRecommendationRoutes);
app.use(`${apiPrefix}/dynamic-pricing`, dynamicPricingRoutes);

process.on('unhandledRejection', (err) => {
  logger.error('未处理的 Promise 拒绝:', err);
});

process.on('uncaughtException', (err) => {
  logger.error('未捕获的异常:', err);
});

app.use(notFoundHandler);
app.use(errorHandler);

const startServer = async () => {
  try {
    await testConnection();
    await connectRedis();
    await connectRabbitMQ();

    const server = app.listen(config.app.port, () => {
      logger.info(`🚀 服务器运行在端口 ${config.app.port}`);
      logger.info(`📖 Swagger 文档: http://localhost:${config.app.port}/api-docs`);
      logger.info(`🌐 API 前缀: ${apiPrefix}`);
    });

    const gracefulShutdown = async () => {
      logger.info('正在关闭服务器...');
      
      server.close(() => {
        logger.info('HTTP 服务器已关闭');
        process.exit(0);
      });

      setTimeout(() => {
        logger.error('强制关闭服务器');
        process.exit(1);
      }, 10000);
    };

    process.on('SIGTERM', gracefulShutdown);
    process.on('SIGINT', gracefulShutdown);

  } catch (error) {
    logger.error('服务器启动失败:', error);
    process.exit(1);
  }
};

startServer();

module.exports = app;
