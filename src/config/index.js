require('dotenv').config();

const parseFileTypes = (types) => {
  if (!types) return [];
  return types.split(',').map(t => t.trim().toLowerCase());
};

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
    database: process.env.DB_NAME || 'project_management',
    dialect: 'postgres',
    pool: {
      max: 20,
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
    prefix: process.env.REDIS_PREFIX || 'pm:'
  },
  rabbitmq: {
    url: process.env.RABBITMQ_URL || 'amqp://guest:guest@localhost:5672',
    notificationQueue: process.env.RABBITMQ_NOTIFICATION_QUEUE || 'notifications',
    taskQueue: process.env.RABBITMQ_TASK_QUEUE || 'task_events',
    projectQueue: process.env.RABBITMQ_PROJECT_QUEUE || 'project_events',
    activityQueue: 'activity_events',
    milestoneQueue: 'milestone_reminders'
  },
  storage: {
    type: process.env.STORAGE_TYPE || 'local',
    localPath: process.env.STORAGE_LOCAL_PATH || './uploads',
    s3: {
      accessKeyId: process.env.S3_ACCESS_KEY,
      secretAccessKey: process.env.S3_SECRET_KEY,
      region: process.env.S3_REGION || 'us-east-1',
      bucket: process.env.S3_BUCKET
    }
  },
  log: {
    level: process.env.LOG_LEVEL || 'info'
  },
  upload: {
    maxFileSize: parseInt(process.env.MAX_FILE_SIZE, 10) || 10 * 1024 * 1024,
    allowedFileTypes: parseFileTypes(process.env.ALLOWED_FILE_TYPES) || [
      'pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx',
      'jpg', 'jpeg', 'png', 'gif', 'txt', 'zip'
    ]
  },
  cache: {
    projectListTTL: 300,
    userPermissionsTTL: 600,
    activeProjectsTTL: 120
  }
};
