const Stripe = require('stripe');
const { Op } = require('sequelize');
const config = require('../config');
const { Invoice, Payment, UserSubscription, User, SubscriptionPlan } = require('../models');
const { publishToQueue, QUEUES } = require('../config/rabbitmq');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const stripe = config.stripe.secretKey ? new Stripe(config.stripe.secretKey) : null;

const paymentService = {
  async createPaymentIntent(userId, amount, options = {}) {
    const { currency = config.stripe.currency, metadata = {}, paymentMethodType = 'card' } = options;

    if (!stripe) {
      throw new AppError('Stripe 未配置', 500, 'STRIPE_NOT_CONFIGURED');
    }

    const amountInCents = Math.round(parseFloat(amount) * 100);

    const paymentIntent = await stripe.paymentIntents.create({
      amount: amountInCents,
      currency,
      payment_method_types: [paymentMethodType],
      metadata: {
        userId,
        ...metadata
      }
    });

    return {
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      amount: amount,
      currency
    };
  },

  async processStripeWebhook(signature, body) {
    if (!stripe) {
      throw new AppError('Stripe 未配置', 500, 'STRIPE_NOT_CONFIGURED');
    }

    let event;
    try {
      event = stripe.webhooks.constructEvent(
        body,
        signature,
        config.stripe.webhookSecret
      );
    } catch (err) {
      throw new AppError('Webhook 签名验证失败', 400, 'WEBHOOK_SIGNATURE_ERROR');
    }

    logger.info(`收到 Stripe Webhook 事件: ${event.type}`);

    switch (event.type) {
      case 'payment_intent.succeeded':
        await this.handlePaymentSucceeded(event.data.object);
        break;
      case 'payment_intent.payment_failed':
        await this.handlePaymentFailed(event.data.object);
        break;
      case 'invoice.paid':
        await this.handleInvoicePaid(event.data.object);
        break;
      case 'invoice.payment_failed':
        await this.handleInvoicePaymentFailed(event.data.object);
        break;
      case 'customer.subscription.updated':
        await this.handleSubscriptionUpdated(event.data.object);
        break;
      case 'customer.subscription.deleted':
        await this.handleSubscriptionCancelled(event.data.object);
        break;
      default:
        logger.debug(`未处理的 Stripe 事件类型: ${event.type}`);
    }

    return { received: true, eventType: event.type };
  },

  async handlePaymentSucceeded(paymentIntent) {
    const { id, amount, currency, metadata, charges } = paymentIntent;
    const amountInDollars = amount / 100;

    const userId = metadata?.userId;
    const invoiceId = metadata?.invoiceId;
    const subscriptionId = metadata?.subscriptionId;

    let payment = await Payment.findOne({
      where: { stripe_payment_intent_id: id }
    });

    if (!payment) {
      payment = await Payment.create({
        user_id: userId,
        invoice_id: invoiceId,
        payment_method: 'card',
        payment_provider: 'stripe',
        amount: amountInDollars,
        currency: currency.toUpperCase(),
        status: 'succeeded',
        stripe_payment_intent_id: id,
        stripe_charge_id: charges?.data?.[0]?.id,
        payment_metadata: metadata,
        succeeded_at: new Date()
      });
    } else {
      await payment.update({
        status: 'succeeded',
        succeeded_at: new Date(),
        stripe_charge_id: charges?.data?.[0]?.id
      });
    }

    if (invoiceId) {
      const invoice = await Invoice.findByPk(invoiceId);
      if (invoice && invoice.status !== 'paid') {
        await invoice.update({
          status: 'paid',
          paid_at: new Date(),
          payment_method: 'card'
        });
      }
    }

    await publishToQueue(QUEUES.BILLING, {
      type: 'payment_succeeded',
      paymentId: payment.id,
      userId,
      invoiceId,
      subscriptionId,
      amount: amountInDollars,
      timestamp: Date.now()
    });

    logger.info(`支付成功: paymentId=${payment.id}, amount=${amountInDollars}`);
    return payment;
  },

  async handlePaymentFailed(paymentIntent) {
    const { id, amount, currency, metadata, last_payment_error } = paymentIntent;
    const amountInDollars = amount / 100;

    const userId = metadata?.userId;
    const invoiceId = metadata?.invoiceId;
    const subscriptionId = metadata?.subscriptionId;

    let payment = await Payment.findOne({
      where: { stripe_payment_intent_id: id }
    });

    if (!payment) {
      payment = await Payment.create({
        user_id: userId,
        invoice_id: invoiceId,
        payment_method: 'card',
        payment_provider: 'stripe',
        amount: amountInDollars,
        currency: currency.toUpperCase(),
        status: 'failed',
        stripe_payment_intent_id: id,
        failure_reason: last_payment_error?.message,
        payment_metadata: metadata
      });
    } else {
      await payment.update({
        status: 'failed',
        failure_reason: last_payment_error?.message
      });
    }

    if (invoiceId) {
      const invoice = await Invoice.findByPk(invoiceId);
      if (invoice) {
        await invoice.update({
          status: 'open'
        });
      }
    }

    await publishToQueue(QUEUES.BILLING, {
      type: 'payment_failed',
      paymentId: payment.id,
      userId,
      invoiceId,
      subscriptionId,
      amount: amountInDollars,
      error: last_payment_error?.message,
      timestamp: Date.now()
    });

    logger.warn(`支付失败: paymentId=${payment.id}, amount=${amountInDollars}, error=${last_payment_error?.message}`);
    return payment;
  },

  async handleInvoicePaid(stripeInvoice) {
    const { id, subscription: stripeSubscriptionId, customer, amount_paid, currency } = stripeInvoice;
    const amountInDollars = amount_paid / 100;

    let subscription = null;
    if (stripeSubscriptionId) {
      subscription = await UserSubscription.findOne({
        where: { stripe_subscription_id: stripeSubscriptionId }
      });
    }

    if (subscription) {
      await subscription.update({
        status: 'active'
      });

      await publishToQueue(QUEUES.BILLING, {
        type: 'subscription_renewed',
        subscriptionId: subscription.id,
        userId: subscription.user_id,
        amount: amountInDollars,
        timestamp: Date.now()
      });
    }

    logger.info(`发票支付成功: stripeInvoiceId=${id}, amount=${amountInDollars}`);
  },

  async handleInvoicePaymentFailed(stripeInvoice) {
    const { id, subscription: stripeSubscriptionId, amount_due, currency } = stripeInvoice;
    const amountInDollars = amount_due / 100;

    let subscription = null;
    if (stripeSubscriptionId) {
      subscription = await UserSubscription.findOne({
        where: { stripe_subscription_id: stripeSubscriptionId }
      });
    }

    if (subscription) {
      await subscription.update({
        status: 'past_due'
      });

      await publishToQueue(QUEUES.REMINDER, {
        type: 'payment_failed_reminder',
        subscriptionId: subscription.id,
        userId: subscription.user_id,
        amount: amountInDollars,
        timestamp: Date.now()
      });
    }

    logger.warn(`发票支付失败: stripeInvoiceId=${id}, amount=${amountInDollars}`);
  },

  async handleSubscriptionUpdated(subscription) {
    const { id, status } = subscription;

    const localSubscription = await UserSubscription.findOne({
      where: { stripe_subscription_id: id }
    });

    if (localSubscription) {
      const mappedStatus = this.mapStripeStatus(status);
      await localSubscription.update({ status: mappedStatus });
      logger.info(`订阅状态已同步: subscriptionId=${localSubscription.id}, status=${mappedStatus}`);
    }
  },

  async handleSubscriptionCancelled(subscription) {
    const { id } = subscription;

    const localSubscription = await UserSubscription.findOne({
      where: { stripe_subscription_id: id }
    });

    if (localSubscription) {
      await localSubscription.update({
        status: 'cancelled',
        cancelled_at: new Date()
      });
      logger.info(`订阅已取消: subscriptionId=${localSubscription.id}`);
    }
  },

  mapStripeStatus(stripeStatus) {
    const statusMap = {
      'active': 'active',
      'trialing': 'trialing',
      'past_due': 'past_due',
      'incomplete': 'pending',
      'incomplete_expired': 'expired',
      'canceled': 'cancelled',
      'unpaid': 'past_due'
    };
    return statusMap[stripeStatus] || 'pending';
  },

  async getPaymentById(paymentId, userId = null) {
    const where = { id: paymentId };
    if (userId) where.user_id = userId;

    const payment = await Payment.findOne({
      where,
      include: [
        { model: Invoice, as: 'invoice' },
        { model: User, as: 'user', attributes: ['id', 'email', 'name'] }
      ]
    });

    if (!payment) {
      throw new AppError('支付记录不存在', 404, 'PAYMENT_NOT_FOUND');
    }

    return this.formatPayment(payment);
  },

  async getUserPayments(userId, options = {}) {
    const { page = 1, limit = 20, status } = options;
    const offset = (page - 1) * limit;

    const where = { user_id: userId };
    if (status) where.status = status;

    const { count, rows } = await Payment.findAndCountAll({
      where,
      include: [{ model: Invoice, as: 'invoice' }],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      payments: rows.map(this.formatPayment),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async createStripeCustomer(user) {
    if (!stripe) {
      throw new AppError('Stripe 未配置', 500, 'STRIPE_NOT_CONFIGURED');
    }

    const customer = await stripe.customers.create({
      email: user.email,
      name: user.name,
      metadata: {
        userId: user.id
      }
    });

    return customer.id;
  },

  async createStripeSubscription(userId, planId, customerId = null) {
    if (!stripe) {
      throw new AppError('Stripe 未配置', 500, 'STRIPE_NOT_CONFIGURED');
    }

    const user = await User.findByPk(userId);
    if (!user) {
      throw new AppError('用户不存在', 404, 'USER_NOT_FOUND');
    }

    const plan = await SubscriptionPlan.findByPk(planId);
    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    if (!customerId) {
      customerId = await this.createStripeCustomer(user);
    }

    const subscription = await stripe.subscriptions.create({
      customer: customerId,
      items: [{ price: plan.stripe_price_id || planId }],
      trial_period_days: plan.has_trial ? plan.trial_days : undefined,
      metadata: {
        userId,
        planId,
        localPlanId: plan.id
      }
    });

    return subscription;
  },

  formatPayment(payment) {
    const json = payment.toJSON();
    return {
      id: json.id,
      userId: json.user_id,
      userEmail: json.user?.email,
      userName: json.user?.name,
      invoiceId: json.invoice_id,
      invoiceNumber: json.invoice?.invoice_number,
      paymentMethod: json.payment_method,
      paymentProvider: json.payment_provider,
      amount: parseFloat(json.amount),
      currency: json.currency,
      status: json.status,
      failureReason: json.failure_reason,
      refundAmount: json.refund_amount ? parseFloat(json.refund_amount) : 0,
      refundReason: json.refund_reason,
      metadata: json.payment_metadata,
      stripePaymentIntentId: json.stripe_payment_intent_id,
      stripeChargeId: json.stripe_charge_id,
      succeededAt: json.succeeded_at,
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  }
};

module.exports = paymentService;
