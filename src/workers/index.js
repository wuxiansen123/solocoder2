const logger = require('../utils/logger');
const { connectRabbitMQ, QUEUES } = require('../config/rabbitmq');
const { testConnection } = require('../config/database');
const { connectRedis } = require('../config/redis');
const notificationService = require('../services/notificationService');

const startWorkers = async () => {
  try {
    logger.info('正在启动工作进程...');

    await testConnection();
    logger.info('✓ 数据库连接成功');

    try {
      await connectRedis();
      logger.info('✓ Redis 连接成功');
    } catch (redisError) {
      logger.warn('Redis 连接失败:', redisError.message);
    }

    await connectRabbitMQ();
    logger.info('✓ RabbitMQ 连接成功');

    const { consumeFromQueue } = require('../config/rabbitmq');

    await consumeFromQueue(QUEUES.NOTIFICATION, async (message) => {
      logger.debug('处理通知消息:', message.type);
      return notificationService.processNotification(message);
    }, { prefetch: 10 });
    logger.info('✓ 通知队列消费者已启动');

    await consumeFromQueue(QUEUES.TASK_EVENT, async (message) => {
      logger.debug('处理任务事件:', message.type);
      
      const { Task, ProjectActivity } = require('../models');
      
      if (message.type === 'task_created' || message.type === 'task_status_changed') {
        logger.info(`任务事件: ${message.type} - taskId: ${message.taskId}`);
      }
    }, { prefetch: 5 });
    logger.info('✓ 任务事件队列消费者已启动');

    await consumeFromQueue(QUEUES.PROJECT_EVENT, async (message) => {
      logger.debug('处理项目事件:', message.type);
      
      if (message.type === 'project_created' || message.type === 'project_status_changed') {
        logger.info(`项目事件: ${message.type} - projectId: ${message.projectId}`);
      }
    }, { prefetch: 5 });
    logger.info('✓ 项目事件队列消费者已启动');

    await consumeFromQueue(QUEUES.ACTIVITY, async (message) => {
      logger.debug('处理活动消息:', message.type);
      
      const { ProjectActivity } = require('../models');
      
      try {
        await ProjectActivity.create({
          project_id: message.projectId,
          user_id: message.userId,
          action: message.type,
          details: JSON.stringify(message.data || {}),
          metadata: message.data
        });
      } catch (error) {
        logger.error('保存活动日志失败:', error);
      }
    }, { prefetch: 20 });
    logger.info('✓ 活动队列消费者已启动');

    await consumeFromQueue(QUEUES.MILESTONE, async (message) => {
      logger.debug('处理里程碑提醒:', message.milestoneName);
      
      await notificationService.processNotification({
        type: 'milestone_reminder',
        userId: message.userId,
        title: '里程碑提醒',
        content: `里程碑 "${message.milestoneName}" 即将到期`,
        data: {
          milestoneId: message.milestoneId,
          projectId: message.projectId,
          targetDate: message.targetDate
        }
      });
    }, { prefetch: 5 });
    logger.info('✓ 里程碑提醒队列消费者已启动');

    logger.info('==================================');
    logger.info('🚀 所有工作进程已启动');
    logger.info('==================================');

  } catch (error) {
    logger.error('启动工作进程失败:', error);
    process.exit(1);
  }
};

const gracefulShutdown = async (signal) => {
  logger.info(`\n收到 ${signal} 信号，正在关闭工作进程...`);
  
  const { disconnectRedis } = require('../config/redis');
  const { closeRabbitMQ } = require('../config/rabbitmq');
  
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

startWorkers();

module.exports = { startWorkers };
