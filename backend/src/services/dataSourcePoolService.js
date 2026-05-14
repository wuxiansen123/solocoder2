const { Pool } = require('pg');
const mysql = require('mysql2/promise');
const config = require('../config');
const logger = require('../utils/logger');
const { decrypt } = require('../utils/encryption');

const pools = new Map();

const createPgPool = (dataSource, options = {}) => {
  return new Pool({
    host: dataSource.host,
    port: dataSource.port,
    database: dataSource.database,
    user: dataSource.username,
    password: decrypt(dataSource.passwordEncrypted),
    max: options.max || dataSource.poolMax || config.dataSourcePool.max,
    idleTimeoutMillis: options.idleTimeout || dataSource.poolIdleTimeout || config.dataSourcePool.idleTimeout,
    connectionTimeoutMillis: 5000,
    ...dataSource.connectionParams,
  });
};

const createMySqlPool = (dataSource, options = {}) => {
  return mysql.createPool({
    host: dataSource.host,
    port: dataSource.port,
    database: dataSource.database,
    user: dataSource.username,
    password: decrypt(dataSource.passwordEncrypted),
    waitForConnections: true,
    connectionLimit: options.max || dataSource.poolMax || config.dataSourcePool.max,
    queueLimit: 0,
    idleTimeout: options.idleTimeout || dataSource.poolIdleTimeout || config.dataSourcePool.idleTimeout,
    ...dataSource.connectionParams,
  });
};

const createClickHouseClient = (dataSource) => {
  return {
    type: 'clickhouse',
    config: {
      host: dataSource.host,
      port: dataSource.port,
      database: dataSource.database,
      username: dataSource.username,
      password: decrypt(dataSource.passwordEncrypted),
    },
    query: async (sql, params = {}) => {
      const url = `http://${dataSource.host}:${dataSource.port}`;
      const auth = Buffer.from(`${dataSource.username}:${decrypt(dataSource.passwordEncrypted)}`).toString('base64');
      
      const response = await fetch(`${url}?database=${encodeURIComponent(dataSource.database)}`, {
        method: 'POST',
        headers: {
          'Authorization': `Basic ${auth}`,
          'Content-Type': 'text/plain',
        },
        body: sql,
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(`ClickHouse error: ${errorText}`);
      }

      const text = await response.text();
      const lines = text.trim().split('\n').filter(Boolean);
      
      if (lines.length === 0) return [];
      
      try {
        return lines.map(line => JSON.parse(line));
      } catch {
        return lines.map(line => ({ value: line }));
      }
    },
    end: async () => {},
  };
};

const getPool = async (dataSource) => {
  const key = dataSource.id;
  
  if (pools.has(key)) {
    return pools.get(key);
  }

  let client;
  const retryCount = config.dataSourcePool.retryCount;
  const retryDelay = config.dataSourcePool.retryDelay;

  for (let attempt = 1; attempt <= retryCount; attempt++) {
    try {
      switch (dataSource.type) {
        case 'postgresql':
          client = createPgPool(dataSource);
          await client.query('SELECT 1');
          break;
        case 'mysql':
          client = createMySqlPool(dataSource);
          const conn = await client.getConnection();
          await conn.query('SELECT 1');
          conn.release();
          break;
        case 'clickhouse':
          client = createClickHouseClient(dataSource);
          await client.query('SELECT 1');
          break;
        default:
          throw new Error(`Unsupported datasource type: ${dataSource.type}`);
      }

      pools.set(key, client);
      logger.info(`Connection pool created for datasource: ${dataSource.name} (${dataSource.id})`);
      return client;
    } catch (error) {
      logger.warn(`Connection attempt ${attempt}/${retryCount} failed for ${dataSource.name}: ${error.message}`);
      
      if (client?.end) {
        try { await client.end(); } catch {}
      }

      if (attempt < retryCount) {
        await new Promise(resolve => setTimeout(resolve, retryDelay));
      } else {
        throw new Error(`Failed to connect to datasource after ${retryCount} attempts: ${error.message}`);
      }
    }
  }
};

const closePool = async (dataSourceId) => {
  const pool = pools.get(dataSourceId);
  if (pool) {
    try {
      if (pool.end) {
        await pool.end();
      }
      pools.delete(dataSourceId);
      logger.info(`Connection pool closed for datasource: ${dataSourceId}`);
    } catch (error) {
      logger.error(`Error closing pool for ${dataSourceId}:`, error);
    }
  }
};

const closeAllPools = async () => {
  for (const [id, pool] of pools) {
    try {
      if (pool.end) {
        await pool.end();
      }
    } catch (error) {
      logger.error(`Error closing pool ${id}:`, error);
    }
  }
  pools.clear();
};

const executeQuery = async (dataSource, sql, limit = 100) => {
  const client = await getPool(dataSource);
  
  try {
    let rows;
    let totalCount = 0;

    if (dataSource.type === 'postgresql') {
      const limitedSql = sql.trim().toUpperCase().startsWith('LIMIT') 
        ? sql 
        : `${sql} LIMIT ${limit}`;
      
      const result = await client.query(limitedSql);
      rows = result.rows;
      
      const countResult = await client.query(`SELECT COUNT(*) as count FROM (${sql}) as subquery`);
      totalCount = parseInt(countResult.rows[0].count, 10);
    } else if (dataSource.type === 'mysql') {
      const limitedSql = sql.trim().toUpperCase().startsWith('LIMIT')
        ? sql
        : `${sql} LIMIT ${limit}`;
      
      const [result] = await client.query(limitedSql);
      rows = result;
      
      const [countResult] = await client.query(`SELECT COUNT(*) as count FROM (${sql}) as subquery`);
      totalCount = countResult[0]?.count || 0;
    } else if (dataSource.type === 'clickhouse') {
      rows = await client.query(`${sql} LIMIT ${limit}`);
      totalCount = rows.length;
    }

    return {
      rows,
      totalCount,
      columns: rows.length > 0 ? Object.keys(rows[0]) : [],
    };
  } catch (error) {
    logger.error(`Query execution error on ${dataSource.name}:`, error);
    throw error;
  }
};

const testConnection = async (dataSource) => {
  try {
    const client = await getPool(dataSource);
    
    if (dataSource.type === 'postgresql') {
      await client.query('SELECT 1');
    } else if (dataSource.type === 'mysql') {
      const conn = await client.getConnection();
      await conn.query('SELECT 1');
      conn.release();
    } else if (dataSource.type === 'clickhouse') {
      await client.query('SELECT 1');
    }
    
    return { success: true };
  } catch (error) {
    return { success: false, error: error.message };
  }
};

module.exports = {
  getPool,
  closePool,
  closeAllPools,
  executeQuery,
  testConnection,
};
