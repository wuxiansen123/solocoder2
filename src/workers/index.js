const { connectRabbitMQ, consumeFromQueue, QUEUES } = require('../config/rabbitmq');
const { sequelize, testConnection } = require('../config/database');
const logger = require('../utils/logger');
const moment = require('moment');
const cron = require('node-cron');

const billingWorker = async (message) => {
  logger.info('处理账单消息:', message.type);
  
  switch (message.type) {
    case 'subscription_created':
      logger.info(`订阅创建: subscriptionId=${message.subscriptionId}, userId=${message.userId}`);
      break;
    case 'subscription_changed':
      logger.info(`订阅变更: subscriptionId=${message.subscriptionId}, changeType=${message.changeType}`);
      break;
    case 'subscription_renewed':
      logger.info(`订阅续费: subscriptionId=${message.subscriptionId}, amount=${message.amount}`);
      break;
    case 'payment_succeeded':
      logger.info(`支付成功: paymentId=${message.paymentId}, amount=${message.amount}`);
      break;
    case 'payment_failed':
      logger.warn(`支付失败: paymentId=${message.paymentId}, error=${message.error}`);
      break;
    default:
      logger.debug(`未知消息类型: ${message.type}`);
  }
};

const reminderWorker = async (message) => {
  logger.info('处理提醒消息:', message.type);
  
  switch (message.type) {
    case 'expiration_reminder':
      logger.info(`发送过期提醒: subscriptionId=${message.subscriptionId}, days=${message.days}`);
      break;
    case 'trial_expiration_reminder':
      logger.info(`发送试用期到期提醒: subscriptionId=${message.subscriptionId}, days=${message.days}`);
      break;
    case 'payment_failed_reminder':
      logger.info(`发送支付失败提醒: subscriptionId=${message.subscriptionId}, amount=${message.amount}`);
      break;
    default:
      logger.debug(`未知提醒类型: ${message.type}`);
  }
};

const renewalWorker = async (message) => {
  logger.info('处理续费消息:', message.type);
  
  switch (message.type) {
    case 'auto_renewal':
      logger.info(`执行自动续费: subscriptionId=${message.subscriptionId}`);
      break;
    case 'renewal_attempt_failed':
      logger.warn(`自动续费尝试失败: subscriptionId=${message.subscriptionId}, attempt=${message.attemptNumber}`);
      break;
    case 'renewal_attempt_succeeded':
      logger.info(`自动续费成功: subscriptionId=${message.subscriptionId}`);
      break;
    default:
      logger.debug(`未知续费类型: ${message.type}`);
  }
};

const couponBatchIssueWorker = async (message) => {
  logger.info('处理优惠券批量发放:', message.templateId);
  
  const { templateId, userIds, options = {} } = message;
  
  try {
    const { CouponTemplate, UserCoupon } = sequelize.models;
    
    const template = await CouponTemplate.findByPk(templateId);
    if (!template) {
      logger.error(`优惠券模板不存在: ${templateId}`);
      return;
    }
    
    const { Op } = require('sequelize');
    const now = moment();
    
    for (const userId of userIds) {
      try {
        const existingCount = await UserCoupon.count({
          where: {
            template_id: templateId,
            user_id: userId,
            status: { [Op.ne]: 'revoked' }
          }
        });
        
        if (template.per_user_limit && existingCount >= template.per_user_limit) {
          logger.debug(`用户 ${userId} 已达领取上限`);
          continue;
        }
        
        const couponCode = generateCouponCode(template.code_prefix || 'COUPON');
        
        await UserCoupon.create({
          template_id: templateId,
          user_id: userId,
          coupon_code: couponCode,
          status: 'active',
          source: options.source || 'bulk_issue',
          valid_from: now.toDate(),
          valid_until: now.clone().add(template.validity_days || 30, 'days').toDate(),
          device_fingerprint: options.deviceFingerprint,
          ip_address: options.ipAddress,
          issued_by: options.issuedBy
        });
        
        logger.debug(`发放优惠券成功: userId=${userId}, code=${couponCode}`);
      } catch (error) {
        logger.error(`发放优惠券失败: userId=${userId}, error=${error.message}`);
      }
    }
    
    logger.info(`批量发放完成: templateId=${templateId}, total=${userIds.length}`);
  } catch (error) {
    logger.error('优惠券批量发放失败:', error);
    throw error;
  }
};

const couponRedemptionNotifyWorker = async (message) => {
  logger.info('处理优惠券核销通知:', message.redemptionId);
  
  try {
    const { CouponRedemption, UserCoupon, CouponTemplate } = sequelize.models;
    
    const redemption = await CouponRedemption.findByPk(message.redemptionId, {
      include: [
        { model: UserCoupon, as: 'coupon' },
        { model: CouponTemplate, as: 'template' }
      ]
    });
    
    if (!redemption) {
      logger.warn(`核销记录不存在: ${message.redemptionId}`);
      return;
    }
    
    logger.info(`优惠券核销: userId=${redemption.user_id}, amount=${redemption.discount_applied}`);
    
  } catch (error) {
    logger.error('处理优惠券核销通知失败:', error);
  }
};

const couponExpirationWorker = async (message) => {
  logger.info('处理优惠券过期通知:', message.couponId);
  
  try {
    const { UserCoupon } = sequelize.models;
    const { Op } = require('sequelize');
    
    const coupon = await UserCoupon.findByPk(message.couponId);
    if (!coupon) {
      logger.warn(`优惠券不存在: ${message.couponId}`);
      return;
    }
    
    await coupon.update({ status: 'expired' });
    logger.info(`优惠券已过期: code=${coupon.coupon_code}, userId=${coupon.user_id}`);
    
  } catch (error) {
    logger.error('处理优惠券过期通知失败:', error);
  }
};

const promotionScheduledWorker = async (message) => {
  logger.info('处理促销活动调度:', message.promotionId, action=message.action);
  
  try {
    const { Promotion } = sequelize.models;
    
    const promotion = await Promotion.findByPk(message.promotionId);
    if (!promotion) {
      logger.warn(`促销活动不存在: ${message.promotionId}`);
      return;
    }
    
    if (message.action === 'start') {
      await promotion.update({ status: 'active' });
      logger.info(`促销活动已启动: ${promotion.name}`);
    } else if (message.action === 'end') {
      await promotion.update({ status: 'ended' });
      logger.info(`促销活动已结束: ${promotion.name}`);
    }
    
  } catch (error) {
    logger.error('处理促销活动调度失败:', error);
  }
};

const processExpiredCoupons = async () => {
  logger.info('开始处理过期优惠券定时任务');
  
  try {
    const { UserCoupon } = sequelize.models;
    const { Op } = require('sequelize');
    const now = moment();
    
    const result = await UserCoupon.update(
      { status: 'expired' },
      {
        where: {
          status: 'active',
          valid_until: { [Op.lt]: now.toDate() }
        }
      }
    );
    
    logger.info(`处理过期优惠券完成: 数量=${result[0]}`);
  } catch (error) {
    logger.error('处理过期优惠券失败:', error);
  }
};

const processScheduledPromotions = async () => {
  logger.info('开始处理促销活动定时任务');
  
  try {
    const { Promotion } = sequelize.models;
    const { Op } = require('sequelize');
    const now = moment();
    
    await Promotion.update(
      { status: 'active' },
      {
        where: {
          status: 'scheduled',
          start_time: { [Op.lte]: now.toDate() }
        }
      }
    );
    
    await Promotion.update(
      { status: 'ended' },
      {
        where: {
          status: 'active',
          end_time: { [Op.lte]: now.toDate() }
        }
      }
    );
    
    logger.info('促销活动定时任务处理完成');
  } catch (error) {
    logger.error('处理促销活动定时任务失败:', error);
  }
};

const generateCouponCode = (prefix = 'COUPON') => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = `${prefix}-`;
  for (let i = 0; i < 8; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
    if ((i + 1) % 4 === 0 && i !== 7) {
      code += '-';
    }
  }
  return code;
};

const startWorkers = async () => {
  try {
    await testConnection();
    await connectRabbitMQ();
    
    await consumeFromQueue(QUEUES.BILLING, billingWorker, { prefetch: 5, requeueOnError: true });
    await consumeFromQueue(QUEUES.REMINDER, reminderWorker, { prefetch: 10, requeueOnError: true });
    await consumeFromQueue(QUEUES.RENEWAL, renewalWorker, { prefetch: 3, requeueOnError: true });
    await consumeFromQueue(QUEUES.COUPON_BATCH_ISSUE, couponBatchIssueWorker, { prefetch: 10, requeueOnError: true });
    await consumeFromQueue(QUEUES.COUPON_REDEMPTION_NOTIFY, couponRedemptionNotifyWorker, { prefetch: 20, requeueOnError: true });
    await consumeFromQueue(QUEUES.COUPON_EXPIRATION_NOTIFY, couponExpirationWorker, { prefetch: 20, requeueOnError: true });
    await consumeFromQueue(QUEUES.PROMOTION_SCHEDULED, promotionScheduledWorker, { prefetch: 5, requeueOnError: true });
    
    cron.schedule('0 1 * * *', processExpiredCoupons);
    logger.info('✅ 优惠券过期定时任务已启动 (每天 01:00)');
    
    cron.schedule('* * * * *', processScheduledPromotions);
    logger.info('✅ 促销活动定时任务已启动 (每分钟)');
    
    logger.info('✅ 所有 Worker 已启动');
  } catch (error) {
    logger.error('启动 Worker 失败:', error);
    process.exit(1);
  }
};

const gracefulShutdown = async () => {
  logger.info('正在关闭 Worker...');
  process.exit(0);
};

process.on('SIGTERM', gracefulShutdown);
process.on('SIGINT', gracefulShutdown);

startWorkers();

module.exports = {
  billingWorker,
  reminderWorker,
  renewalWorker,
  couponBatchIssueWorker,
  couponRedemptionNotifyWorker,
  couponExpirationWorker,
  promotionScheduledWorker,
  processExpiredCoupons,
  processScheduledPromotions,
  startWorkers
};
