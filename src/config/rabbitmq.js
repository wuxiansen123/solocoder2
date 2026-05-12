const amqp = require('amqplib');
const config = require('./index');
const logger = require('../utils/logger');

let connection = null;
let channel = null;

const QUEUES = {
  BILLING: config.rabbitmq.billingQueue,
  REMINDER: config.rabbitmq.reminderQueue,
  RENEWAL: config.rabbitmq.renewalQueue,
  COUPON_BATCH_ISSUE: config.rabbitmq.couponBatchIssueQueue,
  COUPON_REDEMPTION_NOTIFY: config.rabbitmq.couponRedemptionNotifyQueue,
  PROMOTION_SCHEDULED: config.rabbitmq.promotionScheduledQueue,
  COUPON_EXPIRATION_NOTIFY: config.rabbitmq.couponExpirationNotifyQueue
};

const connectRabbitMQ = async () => {
  try {
    connection = await amqp.connect(config.rabbitmq.url);
    channel = await connection.createChannel();

    await Promise.all([
      channel.assertQueue(QUEUES.BILLING, { durable: true }),
      channel.assertQueue(QUEUES.REMINDER, { durable: true }),
      channel.assertQueue(QUEUES.RENEWAL, { durable: true }),
      channel.assertQueue(QUEUES.COUPON_BATCH_ISSUE, { durable: true }),
      channel.assertQueue(QUEUES.COUPON_REDEMPTION_NOTIFY, { durable: true }),
      channel.assertQueue(QUEUES.PROMOTION_SCHEDULED, { durable: true }),
      channel.assertQueue(QUEUES.COUPON_EXPIRATION_NOTIFY, { durable: true })
    ]);

    logger.info('✅ RabbitMQ 连接成功');

    connection.on('error', (err) => {
      logger.error('RabbitMQ 连接错误:', err);
    });

    connection.on('close', () => {
      logger.warn('RabbitMQ 连接已关闭，尝试重连...');
      setTimeout(connectRabbitMQ, 5000);
    });

    return { connection, channel };
  } catch (error) {
    logger.error('❌ RabbitMQ 连接失败:', error);
    throw error;
  }
};

const publishToQueue = async (queueName, message) => {
  if (!channel) {
    throw new Error('RabbitMQ 连接未建立');
  }

  try {
    const messageBuffer = Buffer.from(JSON.stringify(message));
    await channel.sendToQueue(queueName, messageBuffer, {
      persistent: true
    });
    logger.debug(`消息已发送到队列 ${queueName}`);
    return true;
  } catch (error) {
    logger.error(`发送消息到队列 ${queueName} 失败:`, error);
    throw error;
  }
};

const consumeFromQueue = async (queueName, handler, options = {}) => {
  if (!channel) {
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
  } catch (error) {
    logger.error(`消费队列 ${queueName} 失败:`, error);
    throw error;
  }
};

const closeRabbitMQ = async () => {
  try {
    if (channel) {
      await channel.close();
    }
    if (connection) {
      await connection.close();
    }
    logger.info('RabbitMQ 连接已关闭');
  } catch (error) {
    logger.error('关闭 RabbitMQ 连接失败:', error);
  }
};

module.exports = {
  connectRabbitMQ,
  publishToQueue,
  consumeFromQueue,
  closeRabbitMQ,
  QUEUES
};
