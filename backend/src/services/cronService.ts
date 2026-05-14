import cron from 'node-cron';
import { Document, ExportTask } from '../models';
import logger from '../utils/logger';
import fs from 'fs';
import path from 'path';

const startCronJobs = () => {
  cron.schedule('0 0 * * *', async () => {
    try {
      logger.info('Running cleanup for expired documents in trash...');

      const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000);

      const result = await Document.destroy({
        where: {
          is_deleted: true,
          deleted_at: {
            [Symbol('lte') as any]: thirtyDaysAgo,
          },
        },
      });

      logger.info(`Permanently deleted ${result} documents from trash`);
    } catch (error) {
      logger.error('Error cleaning up trash:', error);
    }
  });

  cron.schedule('0 */6 * * *', async () => {
    try {
      logger.info('Running cleanup for expired export tasks...');

      const now = new Date();

      const expiredTasks = await ExportTask.findAll({
        where: {
          expires_at: {
            [Symbol('lte') as any]: now,
          },
        },
      });

      for (const task of expiredTasks) {
        if (task.file_path && fs.existsSync(task.file_path)) {
          try {
            fs.unlinkSync(task.file_path);
          } catch (e) {
            logger.warn(`Failed to delete export file: ${task.file_path}`);
          }
        }

        await task.destroy();
      }

      logger.info(`Cleaned up ${expiredTasks.length} expired export tasks`);
    } catch (error) {
      logger.error('Error cleaning up export tasks:', error);
    }
  });

  logger.info('Cron jobs started');
};

export default startCronJobs;
