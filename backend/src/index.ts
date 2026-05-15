import express from 'express';
import http from 'http';
import cors from 'cors';
import helmet from 'helmet';
import morgan from 'morgan';
import cron from 'node-cron';
import config from './config';
import sequelize from './config/database';
import { connectRedis } from './config/redis';
import { setupNotificationSocket } from './socket/notificationSocket';
import { runSlaCheck } from './services/slaService';
import { recommendationService } from './services/RecommendationService';

import authRoutes from './routes/authRoutes';
import ticketRoutes from './routes/ticketRoutes';
import knowledgeRoutes from './routes/knowledgeRoutes';
import reportRoutes from './routes/reportRoutes';
import externalRoutes from './routes/externalRoutes';
import automationRoutes from './routes/automationRoutes';
import recommendationRoutes from './routes/recommendationRoutes';
import customerRoutes from './routes/customerRoutes';
import qualityRoutes from './routes/qualityRoutes';
import batchOperationRoutes from './routes/batchOperationRoutes';
import portalRoutes from './routes/portalRoutes';

const app = express();
const server = http.createServer(app);

app.use(cors());
app.use(helmet());
app.use(morgan('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/tickets', ticketRoutes);
app.use('/api/v1/knowledge', knowledgeRoutes);
app.use('/api/v1/reports', reportRoutes);
app.use('/api/v1/external', externalRoutes);
app.use('/api/v1/automation', automationRoutes);
app.use('/api/v1/recommendations', recommendationRoutes);
app.use('/api/v1/customers', customerRoutes);
app.use('/api/v1/quality', qualityRoutes);
app.use('/api/v1/batch', batchOperationRoutes);
app.use('/api/v1/portal', portalRoutes);

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((_req, res) => {
  res.status(404).json({ code: 404, message: 'Not Found', data: null });
});

app.use((err: any, _req: any, res: any, _next: any) => {
  console.error(err.stack);
  res.status(500).json({ code: 500, message: 'Internal Server Error', data: null });
});

setupNotificationSocket(server);

cron.schedule('*/5 * * * *', () => {
  runSlaCheck().catch(console.error);
});

cron.schedule('0 2 * * 0', () => {
  recommendationService.calculateAllVectors().catch(console.error);
});

const startServer = async () => {
  try {
    await sequelize.authenticate();
    console.log('Database connected successfully');

    await connectRedis();
    console.log('Redis connected successfully');

    server.listen(config.port, () => {
      console.log(`Server running on port ${config.port}`);
      console.log(`Environment: ${config.nodeEnv}`);
    });
  } catch (error) {
    console.error('Failed to start server:', error);
    process.exit(1);
  }
};

startServer();
