const express = require('express');
const http = require('http');
const cors = require('cors');
const helmet = require('helmet');
const path = require('path');

const config = require('./config');
const { errorHandler } = require('./middleware');
const { loginLimiter, apiLimiter } = require('./middleware/rateLimit');
const { initModels } = require('./models');
const redisClient = require('./config/redis');
const logger = require('./utils/logger');

const authRoutes = require('./routes/authRoutes');
const teamRoutes = require('./routes/teamRoutes');
const formRoutes = require('./routes/formRoutes');
const fieldRoutes = require('./routes/fieldRoutes');
const submissionRoutes = require('./routes/submissionRoutes');
const exportRoutes = require('./routes/exportRoutes');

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
app.use('/api', formRoutes);
app.use('/api', fieldRoutes);
app.use('/api', submissionRoutes);
app.use('/api', exportRoutes);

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
      name: 'Form Builder API',
      version: '1.0.0',
      features: [
        'drag-and-drop-form-designer',
        'form-versioning',
        'data-collection',
        'data-export',
        'team-management',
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

const startServer = async () => {
  try {
    logger.info('Connecting to Redis...');
    await redisClient.connect();
    logger.info('Redis connected successfully');

    logger.info('Synchronizing database models...');
    await initModels(false, true);
    logger.info('Database models synchronized');

    logger.info('Initializing scheduled tasks...');
    await scheduledExportService.initializeScheduledTasks();
    logger.info('Scheduled tasks initialized');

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
    await redisClient.disconnect();
    logger.info('Redis connection closed');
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

module.exports = { app, server };
