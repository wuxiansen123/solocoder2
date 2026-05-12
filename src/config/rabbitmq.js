const amqp = require('amqplib');
const config = require('./index');
const logger = require('../utils/logger');

let connection = null;
let channel = null;
let isConnected = false;

const QUEUES = {
  NOTIFICATION: config.rabbitmq.notificationQueue,
  TASK_EVENT: config.rabbitmq.taskQueue,
  PROJECT_EVENT: config.rabbitmq.projectQueue,
  ACTIVITY: config.rabbitmq.activityQueue,
  MILESTONE: config.rabbitmq.milestoneQueue,
  EMAIL: 'email_notifications'
};

const connectRabbitMQ = async () => {
  if (isConnected && channel) {
    return { connection, channel };
  }

  try {
    connection = await amqp.connect(config.rabbitmq.url);
    channel = await connection.createChannel();

    await Promise.all([
      channel.assertQueue(QUEUES.NOTIFICATION, { durable: true }),
      channel.assertQueue(QUEUES.TASK_EVENT, { durable: true }),
      channel.assertQueue(QUEUES.PROJECT_EVENT, { durable: true }),
      channel.assertQueue(QUEUES.ACTIVITY, { durable: true }),
      channel.assertQueue(QUEUES.MILESTONE, { durable: true }),
      channel.assertQueue(QUEUES.EMAIL, { durable: true })
    ]);

    logger.info('✅ RabbitMQ 连接成功');
    isConnected = true;

    connection.on('error', (err) => {
      logger.error('RabbitMQ 连接错误:', err);
      isConnected = false;
    });

    connection.on('close', () => {
      logger.warn('RabbitMQ 连接已关闭，尝试重连...');
      isConnected = false;
      setTimeout(connectRabbitMQ, 5000);
    });

    return { connection, channel };
  } catch (error) {
    logger.error('❌ RabbitMQ 连接失败:', error);
    isConnected = false;
    throw error;
  }
};

const publishToQueue = async (queueName, message, options = {}) => {
  if (!isConnected || !channel) {
    logger.warn('RabbitMQ 未连接，消息无法发送');
    return false;
  }

  try {
    const messageBuffer = Buffer.from(JSON.stringify(message));
    const result = await channel.sendToQueue(queueName, messageBuffer, {
      persistent: true,
      ...options
    });
    
    if (result) {
      logger.debug(`消息已发送到队列 ${queueName}`);
    }
    return result;
  } catch (error) {
    logger.error(`发送消息到队列 ${queueName} 失败:`, error);
    return false;
  }
};

const publishNotification = async (message) => {
  return publishToQueue(QUEUES.NOTIFICATION, message);
};

const publishTaskEvent = async (message) => {
  return publishToQueue(QUEUES.TASK_EVENT, message);
};

const publishProjectEvent = async (message) => {
  return publishToQueue(QUEUES.PROJECT_EVENT, message);
};

const publishActivity = async (message) => {
  return publishToQueue(QUEUES.ACTIVITY, message);
};

const publishMilestoneReminder = async (message) => {
  return publishToQueue(QUEUES.MILESTONE, message);
};

const consumeFromQueue = async (queueName, handler, options = {}) => {
  if (!isConnected || !channel) {
    throw new Error('RabbitMQ 连接未建立');
  }

  try {
    await channel.prefetch(options.prefetch || 1);

    channel.consume(queueName, async (msg) => {
      if (msg) {
        try {
          const message = JSON.parse(msg.content.toString());
          await handler(message);
          channel.ack(msg);
        } catch (error) {
          logger.error(`处理队列 ${queueName} 消息失败:`, error);
          if (options.requeueOnError) {
            channel.nack(msg, false, true);
          } else {
            channel.ack(msg);
          }
        }
      }
    }, { noAck: false });

    logger.info(`开始消费队列 ${queueName}`);
    return true;
  } catch (error) {
    logger.error(`消费队列 ${queueName} 失败:`, error);
    throw error;
  }
};

const closeRabbitMQ = async () => {
  try {
    if (channel) {
      await channel.close();
      channel = null;
    }
    if (connection) {
      await connection.close();
      connection = null;
    }
    isConnected = false;
    logger.info('RabbitMQ 连接已关闭');
  } catch (error) {
    logger.error('关闭 RabbitMQ 连接失败:', error);
  }
};

const getChannel = () => channel;
const getConnection = () => connection;

module.exports = {
  connectRabbitMQ,
  closeRabbitMQ,
  publishToQueue,
  publishNotification,
  publishTaskEvent,
  publishProjectEvent,
  publishActivity,
  publishMilestoneReminder,
  consumeFromQueue,
  getChannel,
  getConnection,
  QUEUES,
  isConnected: () => isConnected
};
