const swaggerJsdoc = require('swagger-jsdoc');
const config = require('./index');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: '会员订阅管理系统 API',
      version: '1.0.0',
      description: '基于 Node.js + Express + PostgreSQL + Redis + RabbitMQ + Stripe 的会员订阅管理系统后端 API 服务',
      contact: {
        name: 'API Support',
        email: 'support@example.com'
      }
    },
    servers: [
      {
        url: `http://localhost:${config.app.port}${config.app.apiPrefix}`,
        description: '开发环境服务器'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT'
        }
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            email: { type: 'string', format: 'email' },
            name: { type: 'string' },
            role: { type: 'string', enum: ['user', 'admin', 'finance'] },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        MembershipTier: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            code: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            displayOrder: { type: 'integer' },
            isActive: { type: 'boolean' },
            benefits: { type: 'object' },
            createdAt: { type: 'string', format: 'date-time' }
          }
        },
        SubscriptionPlan: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            tierId: { type: 'string', format: 'uuid' },
            tierName: { type: 'string' },
            code: { type: 'string' },
            name: { type: 'string' },
            description: { type: 'string' },
            billingCycle: { type: 'string', enum: ['monthly', 'quarterly', 'yearly', 'custom'] },
            basePrice: { type: 'number' },
            currency: { type: 'string' },
            isActive: { type: 'boolean' },
            hasTrial: { type: 'boolean' },
            trialDays: { type: 'integer' }
          }
        },
        UserSubscription: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            planId: { type: 'string', format: 'uuid' },
            planName: { type: 'string' },
            tierId: { type: 'string', format: 'uuid' },
            tierName: { type: 'string' },
            status: { type: 'string', enum: ['pending', 'active', 'trialing', 'past_due', 'cancelled', 'expired', 'paused'] },
            currentPeriodStart: { type: 'string', format: 'date-time' },
            currentPeriodEnd: { type: 'string', format: 'date-time' },
            trialStart: { type: 'string', format: 'date-time' },
            trialEnd: { type: 'string', format: 'date-time' },
            cancelAtPeriodEnd: { type: 'boolean' },
            nextBillingAt: { type: 'string', format: 'date-time' },
            autoRenew: { type: 'boolean' }
          }
        },
        Invoice: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            invoiceNumber: { type: 'string' },
            status: { type: 'string', enum: ['draft', 'open', 'paid', 'void', 'uncollectible'] },
            totalAmount: { type: 'number' },
            currency: { type: 'string' },
            dueDate: { type: 'string', format: 'date-time' },
            paidAt: { type: 'string', format: 'date-time' },
            items: { type: 'array' }
          }
        },
        Payment: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            userId: { type: 'string', format: 'uuid' },
            invoiceId: { type: 'string', format: 'uuid' },
            amount: { type: 'number' },
            currency: { type: 'string' },
            status: { type: 'string', enum: ['pending', 'succeeded', 'failed', 'refunded', 'cancelled'] },
            paymentProvider: { type: 'string', enum: ['stripe', 'alipay', 'wechat', 'manual'] },
            succeededAt: { type: 'string', format: 'date-time' }
          }
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: false },
            message: { type: 'string' },
            code: { type: 'string' },
            data: { type: 'null' }
          }
        },
        SuccessResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', example: true },
            message: { type: 'string' },
            data: { type: 'object' }
          }
        }
      }
    },
    security: [
      {
        bearerAuth: []
      }
    ]
  },
  apis: [
    './src/routes/*.js',
    './src/controllers/*.js'
  ]
};

const swaggerSpec = swaggerJsdoc(options);

module.exports = swaggerSpec;
