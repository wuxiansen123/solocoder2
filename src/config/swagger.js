const swaggerJsdoc = require('swagger-jsdoc');
const config = require('./index');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: '企业级项目管理平台 API',
      version: '1.0.0',
      description: '基于 Node.js + Express + PostgreSQL + Redis + RabbitMQ 的企业级项目管理系统后端服务',
      contact: {
        name: '开发团队',
        email: 'dev@example.com'
      },
      license: {
        name: 'MIT',
        url: 'https://opensource.org/licenses/MIT'
      }
    },
    servers: [
      {
        url: `http://localhost:${config.app.port}${config.app.apiPrefix}`,
        description: '本地开发服务器'
      }
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
          description: 'JWT 认证令牌，格式：Bearer {token}'
        }
      },
      schemas: {
        User: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            username: { type: 'string' },
            email: { type: 'string', format: 'email' },
            name: { type: 'string' },
            phone: { type: 'string' },
            avatar: { type: 'string' },
            role: {
              type: 'string',
              enum: ['admin', 'manager', 'member'],
              default: 'member'
            },
            is_active: { type: 'boolean', default: true }
          }
        },
        Project: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            description: { type: 'string' },
            status: {
              type: 'string',
              enum: ['planning', 'in_progress', 'completed', 'archived'],
              default: 'planning'
            },
            priority: {
              type: 'string',
              enum: ['low', 'medium', 'high', 'critical'],
              default: 'medium'
            },
            start_date: { type: 'string', format: 'date' },
            end_date: { type: 'string', format: 'date' },
            budget: { type: 'number' },
            tags: { type: 'array', items: { type: 'string' } }
          }
        },
        Task: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            description: { type: 'string' },
            status: {
              type: 'string',
              enum: ['pending', 'in_progress', 'reviewing', 'completed', 'cancelled'],
              default: 'pending'
            },
            priority: {
              type: 'string',
              enum: ['low', 'medium', 'high', 'critical'],
              default: 'medium'
            },
            project_id: { type: 'string', format: 'uuid' },
            parent_id: { type: 'string', format: 'uuid', nullable: true },
            assignee_id: { type: 'string', format: 'uuid', nullable: true },
            start_date: { type: 'string', format: 'date' },
            due_date: { type: 'string', format: 'date' },
            estimated_hours: { type: 'number' },
            actual_hours: { type: 'number' },
            progress: { type: 'integer', minimum: 0, maximum: 100 }
          }
        },
        Notification: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            user_id: { type: 'string', format: 'uuid' },
            type: {
              type: 'string',
              enum: ['task_assigned', 'task_status_changed', 'task_commented', 'project_invited', 'milestone_reminder', 'mention']
            },
            title: { type: 'string' },
            content: { type: 'string' },
            is_read: { type: 'boolean', default: false },
            data: { type: 'object' }
          }
        },
        Milestone: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            description: { type: 'string' },
            target_date: { type: 'string', format: 'date' },
            status: {
              type: 'string',
              enum: ['pending', 'completed', 'overdue'],
              default: 'pending'
            }
          }
        },
        File: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            original_name: { type: 'string' },
            mime_type: { type: 'string' },
            size: { type: 'integer' },
            storage_type: {
              type: 'string',
              enum: ['local', 's3']
            },
            file_path: { type: 'string' }
          }
        },
        Error: {
          type: 'object',
          properties: {
            success: { type: 'boolean', default: false },
            error: {
              type: 'object',
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                details: { type: 'object' }
              }
            }
          }
        },
        PaginatedResponse: {
          type: 'object',
          properties: {
            success: { type: 'boolean', default: true },
            data: {
              type: 'object',
              properties: {
                items: { type: 'array' },
                pagination: {
                  type: 'object',
                  properties: {
                    page: { type: 'integer' },
                    limit: { type: 'integer' },
                    total: { type: 'integer' },
                    pages: { type: 'integer' }
                  }
                }
              }
            }
          }
        }
      }
    },
    security: [
      {
        bearerAuth: []
      }
    ],
    tags: [
      {
        name: '认证',
        description: '用户注册、登录、个人资料管理'
      },
      {
        name: '项目',
        description: '项目管理相关接口'
      },
      {
        name: '任务',
        description: '任务管理相关接口'
      },
      {
        name: '团队',
        description: '团队管理相关接口'
      },
      {
        name: '通知',
        description: '通知消息相关接口'
      },
      {
        name: '文件',
        description: '文件上传和管理相关接口'
      }
    ]
  },
  apis: ['./src/routes/*.js', './src/controllers/*.js']
};

const specs = swaggerJsdoc(options);

module.exports = { specs };
