const moment = require('moment');
const { Op } = require('sequelize');
const {
  Invoice,
  InvoiceItem,
  UserSubscription,
  User,
  SubscriptionPlan
} = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const invoiceService = {
  generateInvoiceNumber() {
    const prefix = 'INV';
    const date = moment().format('YYYYMMDD');
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `${prefix}${date}${random}`;
  },

  async createInvoice(userId, subscription, options = {}) {
    const { billingAddress, notes, items = [], prorationAmount = 0 } = options;

    const plan = subscription.plan || await SubscriptionPlan.findByPk(subscription.plan_id);
    if (!plan) {
      throw new AppError('订阅计划不存在', 404, 'PLAN_NOT_FOUND');
    }

    const baseAmount = parseFloat(plan.base_price) * (subscription.quantity || 1);
    const subtotal = baseAmount + prorationAmount;
    const taxAmount = 0;
    const discountAmount = 0;
    const totalAmount = subtotal + taxAmount - discountAmount;

    const invoiceNumber = await this.getUniqueInvoiceNumber();

    const invoice = await Invoice.create({
      user_id: userId,
      subscription_id: subscription.id,
      invoice_number: invoiceNumber,
      status: 'draft',
      billing_cycle: plan.billing_cycle,
      billing_address: billingAddress,
      total_amount: totalAmount,
      subtotal_amount: subtotal,
      tax_amount: taxAmount,
      discount_amount: discountAmount,
      currency: plan.currency,
      due_date: moment().add(7, 'days').toDate(),
      notes
    });

    const invoiceItems = [];

    invoiceItems.push({
      invoice_id: invoice.id,
      subscription_id: subscription.id,
      plan_id: plan.id,
      description: `${plan.name} - ${plan.billing_cycle === 'monthly' ? '月度' : plan.billing_cycle === 'yearly' ? '年度' : '订阅'}`,
      quantity: subscription.quantity || 1,
      unit_price: parseFloat(plan.base_price),
      amount: baseAmount,
      tax_amount: 0,
      discount_amount: 0,
      period_start: subscription.current_period_start,
      period_end: subscription.current_period_end,
      item_type: 'subscription'
    });

    if (prorationAmount > 0) {
      invoiceItems.push({
        invoice_id: invoice.id,
        subscription_id: subscription.id,
        plan_id: plan.id,
        description: '按比例计算费用',
        quantity: 1,
        unit_price: prorationAmount,
        amount: prorationAmount,
        tax_amount: 0,
        discount_amount: 0,
        item_type: 'proration'
      });
    }

    for (const item of items) {
      invoiceItems.push({
        invoice_id: invoice.id,
        subscription_id: subscription.id,
        ...item
      });
    }

    await InvoiceItem.bulkCreate(invoiceItems);

    logger.info(`创建发票: ${invoice.invoice_number}, 用户: ${userId}, 金额: ${totalAmount}`);
    
    return this.getInvoiceById(invoice.id, userId);
  },

  async getUniqueInvoiceNumber() {
    let invoiceNumber;
    let exists = true;
    let attempts = 0;

    while (exists && attempts < 10) {
      invoiceNumber = this.generateInvoiceNumber();
      exists = await Invoice.findOne({
        where: { invoice_number: invoiceNumber }
      });
      attempts++;
    }

    if (exists) {
      invoiceNumber = `${this.generateInvoiceNumber()}-${Date.now()}`;
    }

    return invoiceNumber;
  },

  async getInvoiceById(invoiceId, userId = null) {
    const where = { id: invoiceId };
    if (userId) where.user_id = userId;

    const invoice = await Invoice.findOne({
      where,
      include: [
        { model: InvoiceItem, as: 'invoice_items' },
        { model: User, as: 'user', attributes: ['id', 'email', 'name'] },
        { model: UserSubscription, as: 'subscription' }
      ]
    });

    if (!invoice) {
      throw new AppError('发票不存在', 404, 'INVOICE_NOT_FOUND');
    }

    return this.formatInvoice(invoice);
  },

  async getUserInvoices(userId, options = {}) {
    const { page = 1, limit = 20, status } = options;
    const offset = (page - 1) * limit;

    const where = { user_id: userId };
    if (status) where.status = status;

    const { count, rows } = await Invoice.findAndCountAll({
      where,
      include: [
        {
          model: UserSubscription,
          as: 'subscription',
          include: [{ model: SubscriptionPlan, as: 'plan' }]
        }
      ],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      invoices: rows.map(this.formatInvoice),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getAllInvoices(options = {}) {
    const { page = 1, limit = 20, status, userId, startDate, endDate } = options;
    const offset = (page - 1) * limit;

    const where = {};
    if (status) where.status = status;
    if (userId) where.user_id = userId;
    if (startDate && endDate) {
      where.created_at = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const { count, rows } = await Invoice.findAndCountAll({
      where,
      include: [
        { model: User, as: 'user', attributes: ['id', 'email', 'name'] },
        {
          model: UserSubscription,
          as: 'subscription',
          include: [{ model: SubscriptionPlan, as: 'plan' }]
        }
      ],
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      invoices: rows.map(this.formatInvoice),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async updateInvoiceStatus(invoiceId, status, options = {}) {
    const invoice = await Invoice.findByPk(invoiceId);
    if (!invoice) {
      throw new AppError('发票不存在', 404, 'INVOICE_NOT_FOUND');
    }

    const updateData = { status };
    
    if (status === 'paid') {
      updateData.paid_at = new Date();
      if (options.paymentMethod) {
        updateData.payment_method = options.paymentMethod;
      }
    }

    await invoice.update(updateData);
    
    logger.info(`发票状态更新: ${invoice.invoice_number}, 状态: ${status}`);
    
    return this.getInvoiceById(invoiceId);
  },

  async getRevenueStatistics(options = {}) {
    const { startDate, endDate, groupBy = 'month' } = options;
    
    const where = { status: 'paid' };
    if (startDate && endDate) {
      where.created_at = {
        [Op.between]: [new Date(startDate), new Date(endDate)]
      };
    }

    const invoices = await Invoice.findAll({
      where,
      attributes: ['id', 'total_amount', 'currency', 'created_at', 'paid_at']
    });

    const totalRevenue = invoices.reduce((sum, inv) => sum + parseFloat(inv.total_amount), 0);
    const totalPaidInvoices = invoices.length;

    const groupedData = {};
    for (const invoice of invoices) {
      let key;
      if (groupBy === 'day') {
        key = moment(invoice.paid_at || invoice.created_at).format('YYYY-MM-DD');
      } else if (groupBy === 'month') {
        key = moment(invoice.paid_at || invoice.created_at).format('YYYY-MM');
      } else {
        key = moment(invoice.paid_at || invoice.created_at).format('YYYY');
      }

      if (!groupedData[key]) {
        groupedData[key] = {
          period: key,
          revenue: 0,
          invoiceCount: 0
        };
      }
      groupedData[key].revenue += parseFloat(invoice.total_amount);
      groupedData[key].invoiceCount++;
    }

    const sortedPeriods = Object.values(groupedData).sort((a, b) => a.period.localeCompare(b.period));

    return {
      totalRevenue: parseFloat(totalRevenue.toFixed(2)),
      totalPaidInvoices,
      groupedData: sortedPeriods,
      currency: 'CNY'
    };
  },

  formatInvoice(invoice) {
    const json = invoice.toJSON();
    return {
      id: json.id,
      userId: json.user_id,
      userEmail: json.user?.email,
      userName: json.user?.name,
      subscriptionId: json.subscription_id,
      subscriptionPlan: json.subscription?.plan?.name,
      invoiceNumber: json.invoice_number,
      status: json.status,
      billingCycle: json.billing_cycle,
      billingAddress: json.billing_address,
      subtotalAmount: parseFloat(json.subtotal_amount),
      taxAmount: parseFloat(json.tax_amount),
      discountAmount: parseFloat(json.discount_amount),
      totalAmount: parseFloat(json.total_amount),
      currency: json.currency,
      dueDate: json.due_date,
      paidAt: json.paid_at,
      paymentMethod: json.payment_method,
      stripeInvoiceId: json.stripe_invoice_id,
      pdfUrl: json.pdf_url,
      notes: json.notes,
      items: json.invoice_items?.map(item => ({
        id: item.id,
        description: item.description,
        quantity: item.quantity,
        unitPrice: parseFloat(item.unit_price),
        amount: parseFloat(item.amount),
        taxAmount: parseFloat(item.tax_amount),
        discountAmount: parseFloat(item.discount_amount),
        itemType: item.item_type,
        periodStart: item.period_start,
        periodEnd: item.period_end
      })) || [],
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  }
};

module.exports = invoiceService;
