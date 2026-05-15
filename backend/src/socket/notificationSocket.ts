import { Server } from 'ws';
import http from 'http';

interface ExtendedWebSocket extends WebSocket {
  userId?: string;
  isAlive?: boolean;
}

const clients = new Map<string, ExtendedWebSocket[]>();

export const setupNotificationSocket = (server: http.Server) => {
  const wss = new Server({ server, path: '/ws/notifications' });

  wss.on('connection', (ws: ExtendedWebSocket) => {
    ws.isAlive = true;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (message) => {
      try {
        const data = JSON.parse(message.toString());
        if (data.type === 'authenticate' && data.userId) {
          ws.userId = data.userId;
          if (!clients.has(data.userId)) {
            clients.set(data.userId, []);
          }
          clients.get(data.userId)!.push(ws);
        }
      } catch (error) {
        console.error('Failed to parse message:', error);
      }
    });

    ws.on('close', () => {
      if (ws.userId) {
        const userClients = clients.get(ws.userId);
        if (userClients) {
          const index = userClients.indexOf(ws);
          if (index > -1) {
            userClients.splice(index, 1);
          }
          if (userClients.length === 0) {
            clients.delete(ws.userId);
          }
        }
      }
    });
  });

  const interval = setInterval(() => {
    wss.clients.forEach((ws: any) => {
      if (ws.isAlive === false) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(interval);
  });
};

export const sendNotification = (userId: string, notification: any) => {
  const userClients = clients.get(userId);
  if (userClients) {
    userClients.forEach((ws) => {
      if (ws.readyState === 1) {
        ws.send(JSON.stringify({
          type: 'notification',
          data: notification,
        }));
      }
    });
  }
};
