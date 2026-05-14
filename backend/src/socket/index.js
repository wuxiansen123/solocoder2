const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { User, Chart, Dashboard, DataSource } = require('../models');
const { getRedisClient, getRedisSubscriber } = require('../config/redis');
const dataSourcePoolService = require('../services/dataSourcePoolService');
const dashboardService = require('../services/dashboardService');
const logger = require('../utils/logger');

const activeDashboards = new Map();
const dashboardTimers = new Map();
const lastChartValues = new Map();

const HEARTBEAT_INTERVAL = 15000;
const HEARTBEAT_TIMEOUT = 45000;

const setupSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: config.frontendUrl,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: HEARTBEAT_INTERVAL,
    pingTimeout: HEARTBEAT_TIMEOUT,
  });

  initRedisAdapter(io);
  setupMiddleware(io);
  setupEventHandlers(io);

  return io;
};

const initRedisAdapter = async (io) => {
  try {
    const pubClient = getRedisClient();
    const subClient = await getRedisSubscriber();
    io.adapter(createAdapter(pubClient, subClient));
    logger.info('Socket.IO Redis Adapter initialized');
  } catch (error) {
    logger.error('Failed to initialize Redis Adapter:', error);
  }
};

const setupMiddleware = (io) => {
  io.use(async (socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;

      if (!token) {
        return next(new Error('Authentication required'));
      }

      const decoded = jwt.verify(token, config.jwt.accessTokenSecret);
      const user = await User.findByPk(decoded.id);

      if (!user || !user.isActive) {
        return next(new Error('User not found or disabled'));
      }

      socket.user = user;
      socket.join(`user:${user.id}`);
      next();
    } catch (error) {
      logger.error('Socket auth failed:', error.message);
      next(new Error('Authentication failed'));
    }
  });
};

const setupEventHandlers = (io) => {
  io.on('connection', (socket) => {
    logger.info(`Socket connected: user=${socket.user?.id}, socket=${socket.id}`);

    socket.on('join:dashboard', async (dashboardId) => {
      await handleJoinDashboard(io, socket, dashboardId);
    });

    socket.on('leave:dashboard', async (dashboardId) => {
      await handleLeaveDashboard(socket, dashboardId);
    });

    socket.on('chart:refresh', async ({ chartId, linkFilterValues }) => {
      await handleChartRefresh(socket, chartId, linkFilterValues);
    });

    socket.on('dashboard:refresh', async (dashboardId) => {
      await handleDashboardRefresh(io, socket, dashboardId);
    });

    socket.on('filter:change', async ({ chartId, filterValue, filterField }) => {
      await handleFilterChange(io, socket, { chartId, filterValue, filterField });
    });

    socket.on('disconnect', async () => {
      await handleDisconnect(socket);
    });
  });
};

const handleJoinDashboard = async (io, socket, dashboardId) => {
  try {
    const hasAccess = await dashboardService.hasPermission(dashboardId, socket.user.id, 'viewer');
    if (!hasAccess) {
      socket.emit('error', { message: 'Access denied' });
      return;
    }

    if (socket.currentDashboardId && socket.currentDashboardId !== dashboardId) {
      socket.leave(`dashboard:${socket.currentDashboardId}`);
      decrementDashboardCount(socket.currentDashboardId);
    }

    socket.join(`dashboard:${dashboardId}`);
    socket.currentDashboardId = dashboardId;
    incrementDashboardCount(dashboardId);

    logger.info(`User ${socket.user.id} joined dashboard ${dashboardId}`);

    const redisClient = getRedisClient();
    const cachedSnapshot = await redisClient.get(`dashboard:${dashboardId}:snapshot`);
    
    if (cachedSnapshot) {
      socket.emit('dashboard:snapshot', {
        dashboardId,
        data: JSON.parse(cachedSnapshot),
        fromCache: true,
      });
    }

    startDashboardPolling(io, dashboardId);

    socket.to(`dashboard:${dashboardId}`).emit('user:joined', {
      userId: socket.user.id,
      user: {
        id: socket.user.id,
        name: socket.user.name,
      },
    });
  } catch (error) {
    logger.error('Error joining dashboard:', error);
    socket.emit('error', { message: error.message });
  }
};

const handleLeaveDashboard = async (socket, dashboardId) => {
  socket.leave(`dashboard:${dashboardId}`);
  decrementDashboardCount(dashboardId);
  
  if (socket.currentDashboardId === dashboardId) {
    socket.currentDashboardId = null;
  }

  logger.info(`User ${socket.user?.id} left dashboard ${dashboardId}`);
};

const handleChartRefresh = async (socket, chartId, linkFilterValues = {}) => {
  try {
    const chart = await Chart.findByPk(chartId, {
      include: [{ model: Dashboard, as: 'dashboard' }],
    });

    if (!chart) {
      socket.emit('chart:error', { chartId, error: 'Chart not found' });
      return;
    }

    const hasAccess = await dashboardService.hasPermission(
      chart.dashboardId,
      socket.user.id,
      'viewer'
    );

    if (!hasAccess) {
      socket.emit('chart:error', { chartId, error: 'Access denied' });
      return;
    }

    const data = await fetchChartDataWithComparison(chart, linkFilterValues);
    socket.emit('chart:data', data);
  } catch (error) {
    logger.error('Error refreshing chart:', error);
    socket.emit('chart:error', { chartId, error: error.message });
  }
};

const handleDashboardRefresh = async (io, socket, dashboardId) => {
  try {
    const hasAccess = await dashboardService.hasPermission(dashboardId, socket.user.id, 'viewer');
    if (!hasAccess) {
      socket.emit('error', { message: 'Access denied' });
      return;
    }

    const allData = await fetchAllDashboardData(dashboardId);
    
    io.to(`dashboard:${dashboardId}`).emit('dashboard:data', {
      dashboardId,
      data: allData,
      timestamp: new Date().toISOString(),
    });

    const redisClient = getRedisClient();
    const dashboard = await Dashboard.findByPk(dashboardId);
    const ttl = (dashboard?.refreshInterval || 60000) * 2 / 1000;
    await redisClient.setEx(
      `dashboard:${dashboardId}:snapshot`,
      Math.floor(ttl),
      JSON.stringify(allData)
    );
  } catch (error) {
    logger.error('Error refreshing dashboard:', error);
    socket.emit('error', { message: error.message });
  }
};

const handleFilterChange = async (io, socket, { chartId, filterValue, filterField }) => {
  try {
    const chart = await Chart.findByPk(chartId);
    if (!chart || !socket.currentDashboardId) return;

    io.to(`dashboard:${socket.currentDashboardId}`).emit('filter:applied', {
      sourceChartId: chartId,
      filterValue,
      filterField,
    });
  } catch (error) {
    logger.error('Error handling filter change:', error);
  }
};

const handleDisconnect = async (socket) => {
  logger.info(`Socket disconnected: user=${socket.user?.id}, socket=${socket.id}`);

  if (socket.currentDashboardId) {
    decrementDashboardCount(socket.currentDashboardId);
    socket.leave(`dashboard:${socket.currentDashboardId}`);
  }
};

const incrementDashboardCount = (dashboardId) => {
  const count = activeDashboards.get(dashboardId) || 0;
  activeDashboards.set(dashboardId, count + 1);
};

const decrementDashboardCount = (dashboardId) => {
  const count = activeDashboards.get(dashboardId) || 0;
  if (count <= 1) {
    activeDashboards.delete(dashboardId);
    stopDashboardPolling(dashboardId);
  } else {
    activeDashboards.set(dashboardId, count - 1);
  }
};

const startDashboardPolling = (io, dashboardId) => {
  if (dashboardTimers.has(dashboardId)) {
    return;
  }

  const pollDashboard = async () => {
    try {
      const dashboard = await Dashboard.findByPk(dashboardId);
      if (!dashboard) {
        stopDashboardPolling(dashboardId);
        return;
      }

      const allData = await fetchAllDashboardData(dashboardId);
      
      io.to(`dashboard:${dashboardId}`).emit('dashboard:data', {
        dashboardId,
        data: allData,
        timestamp: new Date().toISOString(),
      });

      const redisClient = getRedisClient();
      const ttl = (dashboard.refreshInterval || 60000) * 2 / 1000;
      await redisClient.setEx(
        `dashboard:${dashboardId}:snapshot`,
        Math.floor(ttl),
        JSON.stringify(allData)
      );
    } catch (error) {
      logger.error(`Error polling dashboard ${dashboardId}:`, error);
    }
  };

  pollDashboard();

  Dashboard.findByPk(dashboardId).then(dashboard => {
    if (dashboard) {
      const interval = dashboard.refreshInterval || 60000;
      const timer = setInterval(pollDashboard, interval);
      dashboardTimers.set(dashboardId, timer);
      logger.info(`Started polling for dashboard ${dashboardId} with interval ${interval}ms`);
    }
  });
};

const stopDashboardPolling = (dashboardId) => {
  const timer = dashboardTimers.get(dashboardId);
  if (timer) {
    clearInterval(timer);
    dashboardTimers.delete(dashboardId);
    logger.info(`Stopped polling for dashboard ${dashboardId}`);
  }
};

const fetchAllDashboardData = async (dashboardId) => {
  const charts = await Chart.findAll({
    where: { dashboardId, deletedAt: null },
    include: [{ model: DataSource, as: 'dataSource' }],
  });

  const results = await Promise.allSettled(
    charts.map(chart => fetchChartDataWithComparison(chart, {}))
  );

  return results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    return {
      chartId: charts[index].id,
      error: result.reason?.message || 'Unknown error',
      data: [],
    };
  });
};

const fetchChartDataWithComparison = async (chart, linkFilterValues) => {
  if (!chart.dataSource) {
    return {
      chartId: chart.id,
      data: [],
      error: 'Data source not found',
    };
  }

  const variables = {
    ...chart.variableValues,
    ...linkFilterValues,
  };

  let sql = chart.sqlQuery || '';
  
  Object.entries(variables).forEach(([key, value]) => {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    if (Array.isArray(value)) {
      const escapedValues = value.map(v => `'${String(v).replace(/'/g, "''")}'`).join(', ');
      sql = sql.replace(regex, escapedValues);
    } else if (typeof value === 'string') {
      sql = sql.replace(regex, `'${value.replace(/'/g, "''")}'`);
    } else if (value !== undefined && value !== null) {
      sql = sql.replace(regex, String(value));
    }
  });

  try {
    const result = await dataSourcePoolService.executeQuery(chart.dataSource, sql, 500);
    const currentValue = extractMetricValue(result.rows, chart.fieldMapping);
    const lastValue = lastChartValues.get(chart.id);

    let changeInfo = null;
    if (lastValue !== undefined && currentValue !== undefined && typeof currentValue === 'number') {
      const change = currentValue - lastValue;
      const changePercent = lastValue !== 0 ? (change / lastValue) * 100 : 0;
      
      changeInfo = {
        change,
        changePercent: Math.round(changePercent * 100) / 100,
        isPositive: change >= 0,
      };
    }

    lastChartValues.set(chart.id, currentValue);

    return {
      chartId: chart.id,
      data: result.rows,
      columns: result.columns,
      totalCount: result.totalCount,
      fieldMapping: chart.fieldMapping,
      chartConfig: chart.chartConfig,
      chartType: chart.chartType,
      currentValue,
      previousValue: lastValue,
      changeInfo,
      fetchedAt: new Date().toISOString(),
    };
  } catch (error) {
    logger.error(`Error fetching chart ${chart.id}:`, error);
    return {
      chartId: chart.id,
      error: error.message,
      data: [],
      columns: [],
      totalCount: 0,
    };
  }
};

const extractMetricValue = (rows, fieldMapping) => {
  if (!rows || rows.length === 0) return undefined;

  const yField = fieldMapping?.yField || fieldMapping?.valueField;
  if (yField && rows[0][yField] !== undefined) {
    const value = rows[0][yField];
    if (typeof value === 'number') return value;
    const parsed = parseFloat(value);
    if (!isNaN(parsed)) return parsed;
  }

  const firstValue = Object.values(rows[0])[0];
  if (typeof firstValue === 'number') return firstValue;
  const parsed = parseFloat(firstValue);
  if (!isNaN(parsed)) return parsed;

  return undefined;
};

module.exports = {
  setupSocket,
};
