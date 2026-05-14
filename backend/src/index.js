const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const config = require('./config');
const { testConnection: testDbConnection } = require('./config/database');
const { initRedis, closeRedis } = require('./config/redis');
const logger = require('./utils/logger');
const { setupSocket } = require('./socket');
const { closeAllPools } = require('./services/dataSourcePoolService');

const authRoutes = require('./routes/authRoutes');
const dataSourceRoutes = require('./routes/dataSourceRoutes');
const dashboardRoutes = require('./routes/dashboardRoutes');
const shareRoutes = require('./routes/shareRoutes');
const alertRoutes = require('./routes/alerts');
const reportRoutes = require('./routes/reports');
const templateRoutes = require('./routes/templates');
const analyticsRoutes = require('./routes/analytics');
const performanceRoutes = require('./routes/performance');

const { requestLogger, errorHandler } = require('./middleware');
const scheduler = require('./services/scheduler');
const { OptimizedAlertEngine } = require('./services/optimization/optimizedAlertEngine');

const optimizedAlertEngine = new OptimizedAlertEngine();

const app = express();
const server = http.createServer(app);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'"],
      imgSrc: ["'self'", 'data:', 'https:'],
      connectSrc: ["'self'", 'ws:', 'wss:'],
    },
  },
}));

app.use(cors({
  origin: config.frontendUrl,
  credentials: true,
}));

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));
app.use(requestLogger);

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRoutes);
app.use('/api/data-sources', dataSourceRoutes);
app.use('/api/dashboards', dashboardRoutes);
app.use('/api/shares', shareRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/performance', performanceRoutes);

app.use(errorHandler);

app.use((req, res) => {
  res.status(404).json({ error: 'Not found' });
});

const io = setupSocket(server);

const gracefulShutdown = async (signal) => {
  logger.info(`Received ${signal}, starting graceful shutdown...`);
  
  scheduler.stop();

  server.close(() => {
    logger.info('HTTP server closed');
  });

  await closeAllPools();
  await closeRedis();
  
  process.exit(0);
};

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

const startServer = async () => {
  try {
    await testDbConnection();
    await initRedis();

    await optimizedAlertEngine.init();
    optimizedAlertEngine.start();

    await scheduler.start();

    server.listen(config.port, () => {
      logger.info(`Server running on port ${config.port}`);
      logger.info(`Environment: ${config.nodeEnv}`);
      logger.info(`Frontend URL: ${config.frontendUrl}`);
      logger.info(`Performance optimization: v3.0 enabled`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

module.exports = { app, server, io };
