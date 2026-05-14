const Joi = require('joi');
const { DataSource, QueryTemplate } = require('../models');
const { encrypt, decrypt } = require('../utils/encryption');
const poolService = require('./dataSourcePoolService');
const logger = require('../utils/logger');

const dataSourceSchema = Joi.object({
  name: Joi.string().min(1).max(100).required(),
  type: Joi.string().valid('postgresql', 'mysql', 'clickhouse').required(),
  host: Joi.string().required(),
  port: Joi.number().integer().min(1).max(65535).required(),
  database: Joi.string().required(),
  username: Joi.string().required(),
  password: Joi.string().required(),
  connectionParams: Joi.object().default({}),
  poolMax: Joi.number().integer().min(1).max(50).default(5),
  poolIdleTimeout: Joi.number().integer().min(1000).default(30000),
});

const querySchema = Joi.object({
  sql: Joi.string().required(),
  limit: Joi.number().integer().min(1).max(1000).default(100),
});

const getAllDataSources = async (userId) => {
  const dataSources = await DataSource.findAll({
    where: { createdBy: userId },
    order: [['createdAt', 'DESC']],
  });

  return dataSources.map(ds => ({
    id: ds.id,
    name: ds.name,
    type: ds.type,
    host: ds.host,
    port: ds.port,
    database: ds.database,
    username: ds.username,
    isActive: ds.isActive,
    lastTestAt: ds.lastTestAt,
    createdAt: ds.createdAt,
    updatedAt: ds.updatedAt,
  }));
};

const getDataSourceById = async (id, userId) => {
  const dataSource = await DataSource.findOne({
    where: { id, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  return {
    id: dataSource.id,
    name: dataSource.name,
    type: dataSource.type,
    host: dataSource.host,
    port: dataSource.port,
    database: dataSource.database,
    username: dataSource.username,
    connectionParams: dataSource.connectionParams,
    poolMax: dataSource.poolMax,
    poolIdleTimeout: dataSource.poolIdleTimeout,
    isActive: dataSource.isActive,
    lastTestAt: dataSource.lastTestAt,
    createdAt: dataSource.createdAt,
    updatedAt: dataSource.updatedAt,
  };
};

const createDataSource = async (data, userId) => {
  const { error, value } = dataSourceSchema.validate(data);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const { password, ...rest } = value;

  const dataSource = await DataSource.create({
    ...rest,
    passwordEncrypted: encrypt(password),
    createdBy: userId,
  });

  logger.info(`Data source created: ${dataSource.name} by user ${userId}`);

  return getDataSourceById(dataSource.id, userId);
};

const updateDataSource = async (id, data, userId) => {
  const dataSource = await DataSource.findOne({
    where: { id, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  const { password, ...updates } = data;

  if (password) {
    updates.passwordEncrypted = encrypt(password);
  }

  await dataSource.update(updates);
  
  await poolService.closePool(id);

  logger.info(`Data source updated: ${id} by user ${userId}`);

  return getDataSourceById(id, userId);
};

const deleteDataSource = async (id, userId) => {
  const dataSource = await DataSource.findOne({
    where: { id, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  await poolService.closePool(id);
  await dataSource.destroy();

  logger.info(`Data source deleted: ${id} by user ${userId}`);

  return { success: true };
};

const testDataSourceConnection = async (id, userId) => {
  const dataSource = await DataSource.findOne({
    where: { id, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  const result = await poolService.testConnection(dataSource);

  if (result.success) {
    dataSource.lastTestAt = new Date();
    await dataSource.save();
  }

  return result;
};

const testDataSourceConnectionByConfig = async (config) => {
  const { error, value } = dataSourceSchema.validate(config);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const tempDataSource = {
    ...value,
    id: 'temp-' + Date.now(),
    passwordEncrypted: encrypt(value.password),
  };

  const result = await poolService.testConnection(tempDataSource);
  await poolService.closePool(tempDataSource.id);

  return result;
};

const executeQuery = async (id, queryData, userId) => {
  const { error, value } = querySchema.validate(queryData);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const dataSource = await DataSource.findOne({
    where: { id, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  const processedSql = processSqlVariables(value.sql, value.variables);

  if (!isSqlSafe(processedSql)) {
    throw { statusCode: 400, message: 'Unsafe SQL query detected' };
  }

  return await poolService.executeQuery(dataSource, processedSql, value.limit);
};

const processSqlVariables = (sql, variables = {}) => {
  let processedSql = sql;

  Object.entries(variables).forEach(([key, value]) => {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    
    if (Array.isArray(value)) {
      const escapedValues = value.map(v => `'${String(v).replace(/'/g, "''")}'`).join(', ');
      processedSql = processedSql.replace(regex, escapedValues);
    } else if (typeof value === 'string') {
      processedSql = processedSql.replace(regex, `'${value.replace(/'/g, "''")}'`);
    } else if (value !== undefined && value !== null) {
      processedSql = processedSql.replace(regex, String(value));
    }
  });

  return processedSql;
};

const isSqlSafe = (sql) => {
  const upperSql = sql.toUpperCase().trim();
  
  const dangerousKeywords = [
    'DROP ', 'DELETE FROM', 'TRUNCATE ', 'ALTER TABLE', 
    'CREATE TABLE', 'INSERT INTO', 'UPDATE ',
    'GRANT ', 'REVOKE ', 'EXEC ', 'EXECUTE ',
    'INTO OUTFILE', 'INTO DUMPFILE', 'LOAD DATA',
  ];

  for (const keyword of dangerousKeywords) {
    if (upperSql.includes(keyword)) {
      return false;
    }
  }

  return upperSql.startsWith('SELECT');
};

const getQueryTemplates = async (dataSourceId, userId) => {
  const dataSource = await DataSource.findOne({
    where: { id: dataSourceId, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  return QueryTemplate.findAll({
    where: { dataSourceId, createdBy: userId },
    order: [['createdAt', 'DESC']],
  });
};

const createQueryTemplate = async (dataSourceId, data, userId) => {
  const dataSource = await DataSource.findOne({
    where: { id: dataSourceId, createdBy: userId },
  });

  if (!dataSource) {
    throw { statusCode: 404, message: 'Data source not found' };
  }

  return QueryTemplate.create({
    dataSourceId,
    name: data.name,
    description: data.description,
    sqlTemplate: data.sqlTemplate,
    variables: data.variables || [],
    createdBy: userId,
  });
};

module.exports = {
  getAllDataSources,
  getDataSourceById,
  createDataSource,
  updateDataSource,
  deleteDataSource,
  testDataSourceConnection,
  testDataSourceConnectionByConfig,
  executeQuery,
  processSqlVariables,
  getQueryTemplates,
  createQueryTemplate,
};
