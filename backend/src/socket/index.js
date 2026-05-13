const { Server } = require('socket.io');
const { createAdapter } = require('@socket.io/redis-adapter');
const { v4: uuidv4 } = require('uuid');
const jwt = require('jsonwebtoken');
const config = require('../config');
const { User, TeamMember } = require('../models');
const redisClient = require('../config/redis');
const logger = require('../utils/logger');

const HEARTBEAT_INTERVAL = 15000;
const HEARTBEAT_TIMEOUT = 45000;
const MAX_HTTP_BUFFER_SIZE = 1 * 1024 * 1024;

const connectionStats = new Map();

const setupSocket = (httpServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: config.frontendUrl,
      methods: ['GET', 'POST'],
      credentials: true,
    },
    pingInterval: HEARTBEAT_INTERVAL,
    pingTimeout: HEARTBEAT_TIMEOUT,
    maxHttpBufferSize: MAX_HTTP_BUFFER_SIZE,
    cookie: {
      httpOnly: false,
      secure: config.nodeEnv === 'production',
    },
  });

  if (config.redisUrl) {
    const pubClient = redisClient;
    const subClient = redisClient.duplicate();

    try {
      io.adapter(createAdapter(pubClient, subClient));
      logger.info('Socket.IO Redis Adapter initialized');
    } catch (err) {
      logger.error('Failed to initialize Redis Adapter:', err);
    }
  }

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
      socket.connectTime = Date.now();
      socket.messageCount = 0;

      await redisClient.set(`socket:${socket.id}`, user.id, {
        EX: 24 * 60 * 60,
      });

      await redisClient.sadd(`user:sockets:${user.id}`, socket.id);
      await redisClient.expire(`user:sockets:${user.id}`, 24 * 60 * 60);

      next();
    } catch (err) {
      logger.error('Socket auth failed:', err.message);
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    logger.info(`Socket connected: user=${socket.user.id}, socket=${socket.id}, time=${new Date().toISOString()}`);

    connectionStats.set(socket.id, {
      userId: socket.user.id,
      connectTime: socket.connectTime,
      messageCount: 0,
      lastPingTime: Date.now(),
    });

    io.emit('user:online', {
      userId: socket.user.id,
      user: {
        id: socket.user.id,
        name: socket.user.name,
        avatarUrl: socket.user.avatarUrl,
      },
    });

    socket.on('ping', async () => {
      const stats = connectionStats.get(socket.id);
      if (stats) {
        stats.lastPingTime = Date.now();
        stats.messageCount++;
      }
      socket.messageCount++;
      socket.emit('pong', { timestamp: Date.now() });
    });

    socket.on('board:join', async (boardId) => {
      try {
        const userTeams = await TeamMember.findAll({
          where: { userId: socket.user.id },
          attributes: ['teamId'],
        });

        const teamIds = userTeams.map((tm) => tm.teamId);

        if (socket.currentBoardId && socket.currentBoardId !== boardId) {
          socket.leave(`board:${socket.currentBoardId}`);
          logger.info(`User ${socket.user.id} left previous board ${socket.currentBoardId}`);
        }

        socket.join(`board:${boardId}`);
        socket.currentBoardId = boardId;

        logger.info(`User ${socket.user.id} joined board ${boardId}`);

        socket.to(`board:${boardId}`).emit('user:joined', {
          userId: socket.user.id,
          user: {
            id: socket.user.id,
            name: socket.user.name,
            avatarUrl: socket.user.avatarUrl,
          },
        });
      } catch (err) {
        logger.error('Error joining board:', err);
      }
    });

    socket.on('board:leave', (boardId) => {
      socket.leave(`board:${boardId}`);
      logger.info(`User ${socket.user.id} left board ${boardId}`);

      if (socket.currentBoardId === boardId) {
        socket.currentBoardId = null;
      }

      socket.to(`board:${boardId}`).emit('user:left', {
        userId: socket.user.id,
      });
    });

    socket.on('card:create', (data) => {
      if (socket.currentBoardId) {
        const stats = connectionStats.get(socket.id);
        if (stats) stats.messageCount++;
        
        const eventId = uuidv4();
        const payload = {
          ...data,
          eventId,
          createdBy: {
            id: socket.user.id,
            name: socket.user.name,
          },
          timestamp: Date.now(),
        };

        socket.to(`board:${socket.currentBoardId}`).emit('card:created', payload);
        logger.debug(`Broadcast card:created to board ${socket.currentBoardId}, eventId=${eventId}`);
      }
    });

    socket.on('card:update', (data) => {
      if (socket.currentBoardId) {
        const stats = connectionStats.get(socket.id);
        if (stats) stats.messageCount++;
        
        const eventId = uuidv4();
        const payload = {
          ...data,
          eventId,
          updatedBy: {
            id: socket.user.id,
            name: socket.user.name,
          },
          timestamp: Date.now(),
        };

        socket.to(`board:${socket.currentBoardId}`).emit('card:updated', payload);
      }
    });

    socket.on('card:move', (data) => {
      if (socket.currentBoardId) {
        const stats = connectionStats.get(socket.id);
        if (stats) stats.messageCount++;
        
        const eventId = uuidv4();
        const payload = {
          ...data,
          eventId,
          movedBy: {
            id: socket.user.id,
            name: socket.user.name,
          },
          timestamp: Date.now(),
        };

        socket.to(`board:${socket.currentBoardId}`).emit('card:moved', payload);
      }
    });

    socket.on('card:delete', (data) => {
      if (socket.currentBoardId) {
        const stats = connectionStats.get(socket.id);
        if (stats) stats.messageCount++;
        
        const eventId = uuidv4();
        const payload = {
          ...data,
          eventId,
          deletedBy: {
            id: socket.user.id,
            name: socket.user.name,
          },
          timestamp: Date.now(),
        };

        socket.to(`board:${socket.currentBoardId}`).emit('card:deleted', payload);
      }
    });

    socket.on('comment:create', (data) => {
      if (socket.currentBoardId) {
        const stats = connectionStats.get(socket.id);
        if (stats) stats.messageCount++;
        
        const eventId = uuidv4();
        const payload = {
          ...data,
          eventId,
          createdBy: {
            id: socket.user.id,
            name: socket.user.name,
          },
          timestamp: Date.now(),
        };

        socket.to(`board:${socket.currentBoardId}`).emit('comment:created', payload);
      }
    });

    socket.on('disconnect', async (reason) => {
      const stats = connectionStats.get(socket.id);
      const connectionDuration = stats ? Date.now() - stats.connectTime : 0;
      const messageCount = stats ? stats.messageCount : socket.messageCount || 0;

      logger.info(`Socket disconnected: user=${socket.user?.id}, socket=${socket.id}, reason=${reason}, duration=${connectionDuration}ms, messages=${messageCount}`);

      try {
        if (socket.currentBoardId) {
          socket.to(`board:${socket.currentBoardId}`).emit('user:left', {
            userId: socket.user?.id,
          });
        }

        try {
          socket.leaveAll();
        } catch (err) {
          logger.warn('Error calling leaveAll:', err);
        }

        await redisClient.del(`socket:${socket.id}`);

        if (socket.user?.id) {
          await redisClient.srem(`user:sockets:${socket.user.id}`, socket.id);

          const remainingSockets = await redisClient.smembers(`user:sockets:${socket.user.id}`);
          if (!remainingSockets || remainingSockets.length === 0) {
            io.emit('user:offline', {
              userId: socket.user.id,
            });
            await redisClient.del(`user:sockets:${socket.user.id}`);
          }
        }

        connectionStats.delete(socket.id);

        logger.debug(`Cleanup completed for socket ${socket.id}`);
      } catch (err) {
        logger.error(`Error during disconnect cleanup for socket ${socket.id}:`, err);
      }
    });

    socket.on('error', (err) => {
      logger.error(`Socket error: ${socket.id}`, err);
    });
  });

  const checkHeartbeatTimeouts = setInterval(() => {
    const now = Date.now();
    const timeoutThreshold = HEARTBEAT_TIMEOUT + HEARTBEAT_INTERVAL;

    for (const [socketId, stats] of connectionStats.entries()) {
      const timeSinceLastPing = now - stats.lastPingTime;
      
      if (timeSinceLastPing > timeoutThreshold) {
        const socket = io.sockets.sockets.get(socketId);
        if (socket) {
          logger.warn(`Heartbeat timeout for socket ${socketId}, user=${stats.userId}, lastPing=${timeSinceLastPing}ms ago`);
          socket.disconnect(true);
        } else {
          connectionStats.delete(socketId);
        }
      }
    }
  }, 30000);

  io.on('close', () => {
    clearInterval(checkHeartbeatTimeouts);
  });

  return io;
};

const broadcastToBoard = (io, boardId, event, data) => {
  const eventId = uuidv4();
  io.to(`board:${boardId}`).emit(event, {
    ...data,
    eventId,
    timestamp: Date.now(),
  });
};

const getOnlineUsersInBoard = async (boardId, io) => {
  try {
    const room = io?.sockets?.adapter?.rooms?.get(`board:${boardId}`);
    if (!room) return [];

    const userIds = new Set();
    for (const socketId of room) {
      const socket = io.sockets.sockets.get(socketId);
      if (socket?.user?.id) {
        userIds.add(socket.user.id);
      }
    }
    return Array.from(userIds);
  } catch (err) {
    logger.error('Error getting online users:', err);
    return [];
  }
};

module.exports = {
  setupSocket,
  broadcastToBoard,
  getOnlineUsersInBoard,
};
