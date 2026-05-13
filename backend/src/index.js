const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');
const cron = require('node-cron');

const config = require('./config');
const { errorHandler } = require('./middleware');
const { loginLimiter, apiLimiter } = require('./middleware/rateLimit');
const { initModels } = require('./models');
const redisClient = require('./config/redis');
const { setupSocket } = require('./socket');
const logger = require('./utils/logger');
const auditService = require('./services/auditService');
const automationService = require('./services/automationService');

const authRoutes = require('./routes/authRoutes');
const teamRoutes = require('./routes/teamRoutes');
const boardRoutes = require('./routes/boardRoutes');
const cardRoutes = require('./routes/cardRoutes');
const commentRoutes = require('./routes/commentRoutes');
const fileRoutes = require('./routes/fileRoutes');
const filterRoutes = require('./routes/filterRoutes');
const automationRoutes = require('./routes/automationRoutes');
const auditRoutes = require('./routes/auditRoutes');
const searchRoutes = require('./routes/searchRoutes');

const app = express();
const server = http.createServer(app);

app.use(helmet());

app.use(
  cors({
    origin: config.frontendUrl,
    credentials: true,
  })
);

app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

app.use('/uploads', express.static(path.join(process.cwd(), config.uploadDir)));

app.use('/api/auth/login', loginLimiter);

app.use('/api', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api', boardRoutes);
app.use('/api', cardRoutes);
app.use('/api', commentRoutes);
app.use('/api', fileRoutes);
app.use('/api', filterRoutes);
app.use('/api/automation', automationRoutes);
app.use('/api/audit', auditRoutes);
app.use('/api/search', searchRoutes);

app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  });
});

app.get('/', (req, res) => {
  res.json({
    success: true,
    data: {
      name: 'Kanban Platform API',
      version: '2.0.0',
      features: [
        'workflow-automation',
        'full-text-search',
        'socket-reliability',
        'security-audit',
      ],
    },
  });
});

app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Route not found',
  });
});

app.use(errorHandler);

const io = setupSocket(server);

app.set('io', io);

const setupCronJobs = () => {
  cron.schedule('0 3 * * *', async () => {
    logger.info('Running daily cleanup tasks...');

    try {
      const deletedLogs = await auditService.cleanOldLogs(90);
      logger.info(`Cleaned ${deletedLogs} old audit logs`);
    } catch (err) {
      logger.error('Failed to run cleanup tasks:', err);
    }

    try {
      await auditService.flush();
      logger.info('Flushed pending audit logs');
    } catch (err) {
      logger.error('Failed to flush audit logs:', err);
    }
  });

  logger.info('Cron jobs scheduled');
};

const startServer = async () => {
  try {
    logger.info('Connecting to Redis...');
    await redisClient.connect();
    logger.info('Redis connected successfully');

    logger.info('Synchronizing database models...');
    await initModels(false, true);
    logger.info('Database models synchronized');

    logger.info('Loading automation rules into memory...');
    await automationService.loadRulesIntoMemory();
    logger.info('Automation rules loaded');

    setupCronJobs();

    server.listen(config.port, () => {
      logger.info(`Server running on port ${config.port}`);
      logger.info(`Environment: ${config.nodeEnv}`);
    });
  } catch (err) {
    logger.error('Failed to start server:', err);
    process.exit(1);
  }
};

startServer();

const gracefulShutdown = async () => {
  logger.info('Shutting down gracefully...');

  try {
    await auditService.flush();
    logger.info('Pending audit logs flushed');
  } catch (err) {
    logger.error('Error during graceful shutdown:', err);
  }

  server.close(() => {
    logger.info('Server closed');
    process.exit(0);
  });
};

process.on('SIGINT', gracefulShutdown);
process.on('SIGTERM', gracefulShutdown);

module.exports = { app, server, io };
