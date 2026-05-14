import cron from 'node-cron';
import { versionController } from '../controllers/versionController';
import { dashboardCacheService } from './dashboardCacheService';
import { elasticsearchService } from './elasticsearchService';
import { optimizedWebSocketService } from './optimizedWebSocketService';

class CronJobManager {
  private jobs: cron.ScheduledTask[] = [];

  start(): void {
    console.log('[定时任务] 正在启动...');

    this.jobs.push(
      cron.schedule('0 2 * * *', async () => {
        console.log('[定时任务] 执行版本历史聚合');
        try {
          await (versionController as any).runVersionAggregationJob?.();
        } catch (error) {
          console.error('[定时任务] 版本聚合失败:', error);
        }
      })
    );

    this.jobs.push(
      cron.schedule('*/5 * * * *', async () => {
        console.log('[定时任务] 执行仪表盘预聚合');
        try {
          await dashboardCacheService.runPreAggregationJob();
        } catch (error) {
          console.error('[定时任务] 仪表盘聚合失败:', error);
        }
      })
    );

    this.jobs.push(
      cron.schedule('*/5 * * * *', async () => {
        console.log('[定时任务] 处理Elasticsearch索引队列');
        try {
          const { processed, failed } = await elasticsearchService.processQueue();
          if (processed > 0 || failed > 0) {
            console.log(`[定时任务] ES索引处理完成: 成功${processed}, 失败${failed}`);
          }
        } catch (error) {
          console.error('[定时任务] ES队列处理失败:', error);
        }
      })
    );

    this.jobs.push(
      cron.schedule('*/30 * * * *', async () => {
        console.log('[定时任务] 重试失败的ES索引任务');
        try {
          await elasticsearchService.retryFailedTasks();
        } catch (error) {
          console.error('[定时任务] ES重试失败:', error);
        }
      })
    );

    this.jobs.push(
      cron.schedule('0 * * * *', async () => {
        console.log('[定时任务] 清理WebSocket离线缓冲区');
        try {
          await optimizedWebSocketService.cleanupOldOfflineBuffers();
        } catch (error) {
          console.error('[定时任务] 清理离线缓冲区失败:', error);
        }
      })
    );

    console.log('[定时任务] 全部启动完成');
  }

  stop(): void {
    console.log('[定时任务] 正在停止...');
    this.jobs.forEach(job => job.stop());
    this.jobs = [];
    console.log('[定时任务] 已停止');
  }
}

export const cronJobManager = new CronJobManager();
