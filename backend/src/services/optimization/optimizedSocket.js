const msgpack = require('msgpack5');
const hashSum = require('hash-sum');
const logger = require('../../utils/logger');
const { getRedisClient } = require('../../config/redis');

const msgpackCodec = msgpack();

const DEFAULT_CONFIG = {
  visibleInterval: 10000,
  hiddenInterval: 20000,
  inactiveTimeout: 60000,
  maxBatchSize: 100,
  compression: 'msgpack',
};

class OptimizedSocketManager {
  constructor(io) {
    this.io = io;
    this.clients = new Map();
    this.lastStates = new Map();
    this.batchQueues = new Map();
    this.timers = new Map();
    this.redis = null;
    this.config = DEFAULT_CONFIG;
  }

  async init() {
    try {
      this.redis = await getRedisClient();
    } catch (error) {
      logger.warn(`Redis not available for socket manager: ${error.message}`);
    }
  }

  handleConnection(socket) {
    const clientId = socket.id;
    this.clients.set(clientId, {
      socket,
      visibility: 'visible',
      lastPing: Date.now(),
      dashboards: new Set(),
      charts: new Set(),
    });

    logger.debug(`Socket client connected: ${clientId}`);

    socket.on('subscribe:dashboard', (data) => {
      this.subscribeToDashboard(clientId, data.dashboardId);
    });

    socket.on('subscribe:chart', (data) => {
      this.subscribeToChart(clientId, data.chartId);
    });

    socket.on('unsubscribe:dashboard', (data) => {
      this.unsubscribeFromDashboard(clientId, data.dashboardId);
    });

    socket.on('unsubscribe:chart', (data) => {
      this.unsubscribeFromChart(clientId, data.chartId);
    });

    socket.on('visibility:change', (data) => {
      this.handleVisibilityChange(clientId, data.visibility);
    });

    socket.on('ping', () => {
      const client = this.clients.get(clientId);
      if (client) client.lastPing = Date.now();
    });

    socket.on('disconnect', () => {
      this.handleDisconnect(clientId);
    });
  }

  subscribeToDashboard(clientId, dashboardId) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.dashboards.add(dashboardId);
    logger.debug(`Client ${clientId} subscribed to dashboard ${dashboardId}`);
  }

  subscribeToChart(clientId, chartId) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.charts.add(chartId);
    logger.debug(`Client ${clientId} subscribed to chart ${chartId}`);
  }

  unsubscribeFromDashboard(clientId, dashboardId) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.dashboards.delete(dashboardId);
  }

  unsubscribeFromChart(clientId, chartId) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.charts.delete(chartId);
  }

  handleVisibilityChange(clientId, visibility) {
    const client = this.clients.get(clientId);
    if (!client) return;

    client.visibility = visibility;
    logger.debug(`Client ${clientId} visibility changed: ${visibility}`);
  }

  handleDisconnect(clientId) {
    this.clients.delete(clientId);
    this.lastStates.delete(clientId);
    this.batchQueues.delete(clientId);

    if (this.timers.has(clientId)) {
      clearInterval(this.timers.get(clientId));
      this.timers.delete(clientId);
    }

    logger.debug(`Socket client disconnected: ${clientId}`);
  }

  encodeMessage(data) {
    if (this.config.compression === 'msgpack') {
      return msgpackCodec.encode(data);
    }
    return JSON.stringify(data);
  }

  computeDelta(chartId, data) {
    const lastState = this.lastStates.get(chartId);

    if (!lastState) {
      this.lastStates.set(chartId, hashSum(data));
      return {
        type: 'full',
        data,
      };
    }

    const currentHash = hashSum(data);

    if (currentHash === lastState) {
      return null;
    }

    const delta = this.calculateDiff(lastState, data);

    if (delta && Object.keys(delta).length > 0 && Object.keys(delta).length < Object.keys(data).length / 2) {
      this.lastStates.set(chartId, currentHash);
      return {
        type: 'delta',
        delta,
        hash: currentHash,
      };
    }

    this.lastStates.set(chartId, currentHash);
    return {
      type: 'full',
      data,
    };
  }

  calculateDiff(prevHash, currentData) {
    if (!Array.isArray(currentData)) return null;

    const delta = {
      changed: [],
      added: [],
      removed: [],
    };

    for (let i = 0; i < currentData.length; i++) {
      const item = currentData[i];
      const itemHash = hashSum(item);
      delta.changed.push({ index: i, item });
    }

    return delta;
  }

  pushToBatch(clientId, room, message) {
    const key = `${clientId}:${room}`;

    if (!this.batchQueues.has(key)) {
      this.batchQueues.set(key, []);
    }

    const queue = this.batchQueues.get(key);
    queue.push(message);

    if (queue.length >= this.config.maxBatchSize) {
      this.flushBatch(clientId, room);
    }
  }

  flushBatch(clientId, room) {
    const key = `${clientId}:${room}`;
    const queue = this.batchQueues.get(key);

    if (!queue || queue.length === 0) return;

    const client = this.clients.get(clientId);
    if (!client) {
      this.batchQueues.delete(key);
      return;
    }

    const batch = {
      type: 'batch',
      count: queue.length,
      messages: queue,
      timestamp: Date.now(),
    };

    try {
      client.socket.to(room).emit('data:batch', this.encodeMessage(batch));
    } catch (error) {
      logger.error(`Failed to send batch: ${error.message}`);
    }

    this.batchQueues.set(key, []);
  }

  shouldSend(clientId) {
    const client = this.clients.get(clientId);
    if (!client) return false;

    if (client.visibility === 'hidden') {
      return false;
    }

    if (client.visibility === 'background') {
      return Math.random() < 0.5;
    }

    return true;
  }

  broadcastChartUpdate(chartId, data) {
    const startTime = Date.now();
    const delta = this.computeDelta(chartId, data);

    if (!delta) {
      return;
    }

    const message = {
      chartId,
      ...delta,
      timestamp: Date.now(),
    };

    let sentCount = 0;

    for (const [clientId, client] of this.clients) {
      if (client.charts.has(chartId)) {
        if (this.shouldSend(clientId)) {
          this.pushToBatch(clientId, `chart:${chartId}`, message);
          sentCount++;
        }
      }
    }

    const duration = Date.now() - startTime;
    if (sentCount > 0) {
      logger.debug(`Broadcast chart ${chartId} to ${sentCount} clients in ${duration}ms`);
    }
  }

  broadcastDashboardUpdate(dashboardId, data) {
    const startTime = Date.now();

    const message = {
      dashboardId,
      type: 'full',
      data,
      timestamp: Date.now(),
    };

    let sentCount = 0;

    for (const [clientId, client] of this.clients) {
      if (client.dashboards.has(dashboardId)) {
        if (this.shouldSend(clientId)) {
          this.pushToBatch(clientId, `dashboard:${dashboardId}`, message);
          sentCount++;
        }
      }
    }

    const duration = Date.now() - startTime;
    if (sentCount > 0) {
      logger.debug(`Broadcast dashboard ${dashboardId} to ${sentCount} clients in ${duration}ms`);
    }
  }

  broadcastRealtime(chartId, value) {
    const scaledValue = Math.round(value * 10000);

    const message = {
      chartId,
      type: 'realtime',
      value: scaledValue,
      scale: 10000,
      timestamp: Date.now(),
    };

    for (const [clientId, client] of this.clients) {
      if (client.charts.has(chartId) && this.shouldSend(clientId)) {
        try {
          client.socket.emit('data:realtime', this.encodeMessage(message));
        } catch (error) {
          logger.debug(`Failed to send realtime: ${error.message}`);
        }
      }
    }
  }

  getStats() {
    const clientCount = this.clients.size;
    let totalDashboards = 0;
    let totalCharts = 0;

    for (const client of this.clients.values()) {
      totalDashboards += client.dashboards.size;
      totalCharts += client.charts.size;
    }

    return {
      clientCount,
      totalDashboards,
      totalCharts,
      activeLastStates: this.lastStates.size,
      queuedBatches: this.batchQueues.size,
    };
  }
}

module.exports = {
  OptimizedSocketManager,
  DEFAULT_CONFIG,
};
