import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import fs from 'fs';
import path from 'path';
import config from './config';
import { testConnection } from './config/database';
import { getRedisClient } from './config/redis';
import { errorHandler, AppError } from './middleware/errorHandler';
import { createSocketServer } from './socket';
import startCronJobs from './services/cronService';
import { cronJobManager } from './services/cronJobs';
import { optimizedWebSocketService } from './services/optimizedWebSocketService';
import { elasticsearchService } from './services/elasticsearchService';
import logger from './utils/logger';

import authRoutes from './routes/authRoutes';
import teamRoutes from './routes/teamRoutes';
import documentRoutes from './routes/documentRoutes';
import permissionRoutes from './routes/permissionRoutes';
import notificationRoutes from './routes/notificationRoutes';

const app = express();
const server = http.createServer(app);

app.use(helmet());
app.use(
  cors({
    origin: config.clientUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true }));

const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', limiter);

const uploadsDir = path.join(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
  fs.mkdirSync(path.join(uploadsDir, 'imports'), { recursive: true });
  fs.mkdirSync(path.join(uploadsDir, 'exports'), { recursive: true });
  fs.mkdirSync(path.join(uploadsDir, 'files'), { recursive: true });
}

app.get('/health', (req, res) => {
  res.json({
    success: true,
    data: {
      status: 'ok',
      timestamp: new Date().toISOString(),
    },
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/teams', teamRoutes);
app.use('/api/workspace', documentRoutes);
app.use('/api/permissions', permissionRoutes);
app.use('/api/notifications', notificationRoutes);

app.all('*', (req, res, next) => {
  next(new AppError(`Cannot ${req.method} ${req.originalUrl}`, 404));
});

app.use(errorHandler);

const startServer = async () => {
  try {
    await testConnection();
    await getRedisClient();

    const io = createSocketServer(server);
    optimizedWebSocketService.init(io);

    try {
      await elasticsearchService.ensureIndex();
      logger.info('Elasticsearch索引初始化完成');
    } catch (esError) {
      logger.warn('Elasticsearch不可用，将使用数据库回退搜索:', (esError as Error).message);
    }

    if (config.nodeEnv !== 'test') {
      startCronJobs();
      cronJobManager.start();
    }

    server.listen(config.port, () => {
      logger.info(`Server running on port ${config.port} (${config.nodeEnv})`);
    });
  } catch (error) {
    logger.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();

export { app, server };
