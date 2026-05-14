import { io, Socket } from 'socket.io-client';
import { User } from '../types';

let socket: Socket | null = null;

export function getSocket(): Socket | null {
  return socket;
}

export function initializeSocket(user: User): Socket {
  const token = localStorage.getItem('accessToken');
  
  socket = io('http://localhost:3001', {
    auth: {
      token,
      userId: user.id,
      userName: user.name,
    },
    transports: ['websocket', 'polling'],
  });

  socket.on('connect', () => {
    console.log('Socket connected');
  });

  socket.on('disconnect', (reason) => {
    console.log('Socket disconnected:', reason);
  });

  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}

export function joinDocument(socket: Socket, documentId: string, userId: string, userName: string) {
  socket.emit('join-document', { documentId, userId, userName });
}

export function leaveDocument(socket: Socket, documentId: string, userId: string) {
  socket.emit('leave-document', { documentId, userId });
}

export function sendOperation(socket: Socket, documentId: string, operation: any, version: number) {
  socket.emit('document-operation', { documentId, operation, version });
}

export function updateCursor(socket: Socket, documentId: string, cursor: any) {
  socket.emit('cursor-update', { documentId, cursor });
}

export function updateSelection(socket: Socket, documentId: string, selection: any) {
  socket.emit('selection-update', { documentId, selection });
}
