import { io, Socket } from 'socket.io-client';
import { getAccessToken } from './api';

let socket: Socket | null = null;

const processedEventIds = new Set<string>();
const MAX_PROCESSED_EVENTS = 1000;
const HEARTBEAT_INTERVAL = 15000;

let heartbeatTimer: ReturnType<typeof setInterval> | null = null;

const addProcessedEventId = (eventId: string) => {
  if (processedEventIds.size >= MAX_PROCESSED_EVENTS) {
    const oldest = Array.from(processedEventIds).slice(0, 100);
    oldest.forEach((id) => processedEventIds.delete(id));
  }
  processedEventIds.add(eventId);
};

const isEventProcessed = (eventId: string): boolean => {
  return processedEventIds.has(eventId);
};

export const getSocket = (): Socket | null => {
  return socket;
};

export const initSocket = (): Socket => {
  const token = getAccessToken();

  if (socket) {
    return socket;
  }

  socket = io('/', {
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 5,
    reconnectionDelay: 1000,
    reconnectionDelayMax: 5000,
  });

  socket.on('connect', () => {
    console.log('Socket connected:', socket?.id);
    startHeartbeat();
  });

  socket.on('disconnect', (reason) => {
    console.log('Socket disconnected:', reason);
    stopHeartbeat();
  });

  socket.on('connect_error', (error) => {
    console.error('Socket connection error:', error);
  });

  socket.on('reconnect', (attemptNumber) => {
    console.log('Socket reconnected after', attemptNumber, 'attempts');
  });

  const originalOn = socket.on.bind(socket);
  socket.on = (event: string, callback: (...args: unknown[]) => void) => {
    return originalOn(event, (...args: unknown[]) => {
      const data = args[0] as { eventId?: string } | undefined;
      if (data?.eventId) {
        if (isEventProcessed(data.eventId)) {
          console.log('Skipping duplicate event:', data.eventId);
          return;
        }
        addProcessedEventId(data.eventId);
      }
      callback(...args);
    });
  };

  return socket;
};

const startHeartbeat = () => {
  if (heartbeatTimer) {
    stopHeartbeat();
  }

  heartbeatTimer = setInterval(() => {
    if (socket?.connected) {
      socket.emit('ping');
    }
  }, HEARTBEAT_INTERVAL);

  socket?.on('pong', () => {
    // Heartbeat acknowledged by server
  });
};

const stopHeartbeat = () => {
  if (heartbeatTimer) {
    clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
};

export const disconnectSocket = () => {
  stopHeartbeat();
  if (socket) {
    socket.disconnect();
    socket = null;
  }
  processedEventIds.clear();
};

export const joinBoard = (boardId: string) => {
  if (socket) {
    socket.emit('board:join', boardId);
  }
};

export const leaveBoard = (boardId: string) => {
  if (socket) {
    socket.emit('board:leave', boardId);
  }
};

export const emitCardCreate = (data: unknown) => {
  if (socket) {
    socket.emit('card:create', data);
  }
};

export const emitCardUpdate = (data: unknown) => {
  if (socket) {
    socket.emit('card:update', data);
  }
};

export const emitCardMove = (data: unknown) => {
  if (socket) {
    socket.emit('card:move', data);
  }
};

export const emitCardDelete = (data: unknown) => {
  if (socket) {
    socket.emit('card:delete', data);
  }
};

export const emitCommentCreate = (data: unknown) => {
  if (socket) {
    socket.emit('comment:create', data);
  }
};
