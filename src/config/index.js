require('dotenv').config();

module.exports = {
  app: {
    port: parseInt(process.env.PORT, 10) || 3000,
    env: process.env.NODE_ENV || 'development',
    apiPrefix: process.env.API_PREFIX || '/api/v1'
  },
  jwt: {
    secret: process.env.JWT_SECRET || 'default_secret_key_change_this',
    expiresIn: process.env.JWT_EXPIRES_IN || '7d'
  },
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT, 10) || 5432,
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME || 'subscription_management',
    dialect: 'postgres',
    pool: {
      max: 10,
      min: 0,
      acquire: 30000,
      idle: 10000
    },
    logging: process.env.NODE_ENV === 'development' ? console.log : false
  },
  redis: {
    host: process.env.REDIS_HOST || 'localhost',
    port: parseInt(process.env.REDIS_PORT, 10) || 6379,
    password: process.env.REDIS_PASSWORD || undefined,
    db: parseInt(process.env.REDIS_DB, 10) || 0,
    prefix: process.env.REDIS_PREFIX || 'subscription:'
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
    billingQueue: process.env.RABBITMQ_BILLING_QUEUE || 'billing',
    reminderQueue: process.env.RABBITMQ_REMINDER_QUEUE || 'reminders',
    renewalQueue: process.env.RABBITMQ_RENEWAL_QUEUE || 'renewals',
    couponBatchIssueQueue: process.env.RABBITMQ_COUPON_BATCH_ISSUE_QUEUE || 'coupon_batch_issue',
    couponRedemptionNotifyQueue: process.env.RABBITMQ_COUPON_REDEMPTION_NOTIFY_QUEUE || 'coupon_redemption_notify',
    promotionScheduledQueue: process.env.RABBITMQ_PROMOTION_SCHEDULED_QUEUE || 'promotion_scheduled',
    couponExpirationNotifyQueue: process.env.RABBITMQ_COUPON_EXPIRATION_NOTIFY_QUEUE || 'coupon_expiration_notify'
  },
  stripe: {
    secretKey: process.env.STRIPE_SECRET_KEY,
    publishableKey: process.env.STRIPE_PUBLISHABLE_KEY,
    webhookSecret: process.env.STRIPE_WEBHOOK_SECRET,
    currency: process.env.STRIPE_CURRENCY || 'CNY'
  },
  log: {
    level: process.env.LOG_LEVEL || 'info'
  },
  payment: {
    defaultProvider: process.env.DEFAULT_PAYMENT_PROVIDER || 'stripe'
  }
};
