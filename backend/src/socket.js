const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { createClient } = require('redis');
const config = require('./config');
const logger = require('./utils/logger');
const { OptimizedSocketManager } = require('./services/optimization/optimizedSocket');

let io = null;
let socketManager = null;
let pubClient = null;
let subClient = null;

function setupSocket(server) {
  io = new Server(server, {
    cors: {
      origin: config.frontendUrl,
      credentials: true,
      methods: ['GET', 'POST'],
    },
    pingTimeout: 60000,
    pingInterval: 25000,
    transports: ['websocket', 'polling'],
  });

  io.on('connection', (socket) => {
    if (socketManager) {
      socketManager.handleConnection(socket);
    }

    logger.debug(`Socket connected: ${socket.id}`);

    socket.on('join:dashboard', (dashboardId) => {
      socket.join(`dashboard:${dashboardId}`);
      logger.debug(`Socket ${socket.id} joined dashboard:${dashboardId}`);
    });

    socket.on('leave:dashboard', (dashboardId) => {
      socket.leave(`dashboard:${dashboardId}`);
    });

    socket.on('join:chart', (chartId) => {
      socket.join(`chart:${chartId}`);
    });

    socket.on('leave:chart', (chartId) => {
      socket.leave(`chart:${chartId}`);
    });

    socket.on('disconnect', () => {
      logger.debug(`Socket disconnected: ${socket.id}`);
    });
  });

  if (config.redis.url) {
    try {
      pubClient = createClient({ url: config.redis.url });
      subClient = pubClient.duplicate();

      Promise.all([pubClient.connect(), subClient.connect()]).then(() => {
        io.adapter(createAdapter(pubClient, subClient));
        logger.info('Socket.IO Redis adapter initialized');
      }).catch((error) => {
        logger.warn(`Failed to setup Redis adapter: ${error.message}`);
      });
    } catch (error) {
      logger.warn(`Redis adapter setup failed: ${error.message}`);
    }
  }

  socketManager = new OptimizedSocketManager(io);
  socketManager.init();

  return io;
}

function broadcastToDashboard(dashboardId, event, data) {
  if (!io) return;

  if (socketManager) {
    socketManager.broadcastDashboardUpdate(dashboardId, data);
  } else {
    io.to(`dashboard:${dashboardId}`).emit(event, data);
  }
}

function broadcastToChart(chartId, event, data) {
  if (!io) return;

  if (socketManager) {
    socketManager.broadcastChartUpdate(chartId, data);
  } else {
    io.to(`chart:${chartId}`).emit(event, data);
  }
}

function broadcastRealtime(chartId, value) {
  if (!socketManager) return;
  socketManager.broadcastRealtime(chartId, value);
}

function getSocketStats() {
  if (!socketManager) return null;
  return socketManager.getStats();
}

module.exports = {
  setupSocket,
  broadcastToDashboard,
  broadcastToChart,
  broadcastRealtime,
  getSocketStats,
  getIO: () => io,
};
