import express from 'express';
import rateLimit from 'express-rate-limit';
import { createHandler } from 'graphql-http/lib/use/express';
import taskRoutes from './routes/taskRoutes';
import workerRoutes from './routes/workerRoutes';
import deadLetterRoutes from './routes/deadLetterRoutes';
import logRoutes from './routes/logRoutes';
import authRoutes from './routes/authRoutes';
import workflowRoutes from './routes/workflowRoutes';
import tenantRoutes from './routes/tenantRoutes';
import alertRoutes from './routes/alertRoutes';
import calendarRoutes from './routes/calendarRoutes';
import versionRoutes from './routes/versionRoutes';
import { schema } from './graphql/schema';
import { root } from './graphql/resolvers';
import SchedulerService from './services/SchedulerService';
import TimeWheelScheduler from './services/TimeWheelScheduler';
import DispatcherService from './services/DispatcherService';
import StreamDispatcher from './services/StreamDispatcher';
import RetryService from './services/RetryService';
import DagEngine from './services/DagEngine';
import { reportTaskResult } from './controllers/resultController';
import etagMiddleware from './middleware/etag';
import logger from './utils/logger';

const app = express();
const PORT = process.env.PORT || 3000;

const limiter = rateLimit({
  windowMs: 10 * 60 * 1000,
  max: 200,
  message: 'Too many requests from this IP, please try again later.'
});

app.use(limiter);
app.use(express.json());
app.use(etagMiddleware);

app.use('/api/auth', authRoutes);
app.use('/api/tasks', taskRoutes);
app.use('/api/tasks', versionRoutes);
app.use('/api/workers', workerRoutes);
app.use('/api/dead-letter', deadLetterRoutes);
app.use('/api/logs', logRoutes);
app.use('/api/workflows', workflowRoutes);
app.use('/api/tenants', tenantRoutes);
app.use('/api/alerts', alertRoutes);
app.use('/api/calendar', calendarRoutes);
app.post('/api/result', reportTaskResult);

app.all('/graphql', createHandler({
  schema,
  rootValue: root,
  context: (req) => ({
    tenantId: req.headers['x-tenant-id'] ? parseInt(req.headers['x-tenant-id'] as string) : 1,
    userId: (req as any).user?.id
  })
}));

app.get('/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.use((err: any, req: express.Request, res: express.Response, next: express.NextFunction) => {
  logger.error('Unhandled error', err);
  res.status(500).json({ code: 500, message: 'Internal server error', data: null });
});

async function startServices() {
  try {
    const useTimeWheel = process.env.USE_TIME_WHEEL !== 'false';
    
    if (useTimeWheel) {
      await TimeWheelScheduler.start();
      logger.info('TimeWheelScheduler started');
    } else {
      await SchedulerService.start();
      logger.info('SchedulerService started (fallback)');
    }
    
    await StreamDispatcher.start();
    await RetryService.start();
    await DagEngine.start();
    
    logger.info('All services started successfully');
  } catch (error) {
    logger.error('Failed to start services', error);
    process.exit(1);
  }
}

app.listen(PORT, () => {
  logger.info(`Server is running on port ${PORT}`);
  startServices();
});

process.on('SIGTERM', async () => {
  logger.info('SIGTERM signal received: closing HTTP server');
  await SchedulerService.stop();
  process.exit(0);
});

process.on('SIGINT', async () => {
  logger.info('SIGINT signal received: closing HTTP server');
  await SchedulerService.stop();
  process.exit(0);
});

export default app;
