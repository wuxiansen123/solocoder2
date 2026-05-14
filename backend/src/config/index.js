require('dotenv').config();

const config = {
  port: parseInt(process.env.PORT || '3001', 10),
  nodeEnv: process.env.NODE_ENV || 'development',
  frontendUrl: process.env.FRONTEND_URL || 'http://localhost:5173',

  database: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432', 10),
    name: process.env.DB_NAME || 'realtime_dashboard',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || 'postgres',
  },

  redis: {
    url: process.env.REDIS_URL || 'redis://localhost:6379',
  },

  jwt: {
    accessTokenSecret: process.env.JWT_ACCESS_TOKEN_SECRET || 'access-secret',
    refreshTokenSecret: process.env.JWT_REFRESH_TOKEN_SECRET || 'refresh-secret',
    accessTokenExpiry: process.env.JWT_ACCESS_TOKEN_EXPIRY || '15m',
    refreshTokenExpiry: process.env.JWT_REFRESH_TOKEN_EXPIRY || '7d',
  },

  encryption: {
    aesKey: process.env.AES_ENCRYPTION_KEY || '12345678901234567890123456789012',
    aesIv: process.env.AES_IV || '1234567890123456',
  },

  ldap: {
    url: process.env.LDAP_URL,
    bindDn: process.env.LDAP_BIND_DN,
    bindCredentials: process.env.LDAP_BIND_CREDENTIALS,
    searchBase: process.env.LDAP_SEARCH_BASE,
    searchFilter: process.env.LDAP_SEARCH_FILTER || '(uid={{username}})',
    enabled: !!process.env.LDAP_URL,
  },

  dataSourcePool: {
    max: parseInt(process.env.DATA_SOURCE_POOL_MAX || '5', 10),
    idleTimeout: parseInt(process.env.DATA_SOURCE_POOL_IDLE_TIMEOUT || '30000', 10),
    retryCount: parseInt(process.env.DATA_SOURCE_POOL_RETRY_COUNT || '3', 10),
    retryDelay: parseInt(process.env.DATA_SOURCE_POOL_RETRY_DELAY || '5000', 10),
  },

  smtp: {
    host: process.env.SMTP_HOST || 'localhost',
    port: parseInt(process.env.SMTP_PORT || '587', 10),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    from: process.env.SMTP_FROM || 'noreply@example.com',
    secure: process.env.SMTP_SECURE === 'true',
  },

  puppeteer: {
    wsEndpoint: process.env.PUPPETEER_WS_ENDPOINT,
  },

  report: {
    storagePath: process.env.REPORT_STORAGE_PATH || './reports',
    retentionDays: parseInt(process.env.REPORT_RETENTION_DAYS || '7', 10),
  },

  alert: {
    engineInterval: parseInt(process.env.ALERT_ENGINE_INTERVAL || '60000', 10),
    notificationRetryCount: parseInt(process.env.ALERT_NOTIFICATION_RETRY_COUNT || '3', 10),
    notificationRetryDelay: parseInt(process.env.ALERT_NOTIFICATION_RETRY_DELAY || '30000', 10),
  },
};

module.exports = config;
