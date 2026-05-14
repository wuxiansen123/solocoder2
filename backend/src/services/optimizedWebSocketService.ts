import { Server, Socket } from 'socket.io';
import msgpack from 'msgpack5';
import redis from '../config/redis';
import { DocumentCollaborator } from '../models';

const msgpackEncoder = msgpack();

const OFFLINE_BUFFER_TTL = 300; // 5分钟
const BACKGROUND_PUSH_INTERVAL = 500; // 500ms
const LARGE_DOCUMENT_THRESHOLD = 50;

interface DocumentOperation {
  type: string;
  data: any;
  timestamp: number;
  userId: string;
}

class OptimizedWebSocketService {
  private io: Server | null = null;
  private documentSockets: Map<string, Set<string>> = new Map();
  private socketDocuments: Map<string, Set<string>> = new Map();
  private backgroundQueues: Map<string, DocumentOperation[]> = new Map();
  private backgroundTimers: Map<string, NodeJS.Timeout> = new Map();

  init(io: Server): void {
    this.io = io;
    this.setupHandlers();
  }

  private setupHandlers(): void {
    if (!this.io) return;

    this.io.on('connection', (socket: Socket) => {
      const userId = (socket as any).userId;
      if (!userId) {
        socket.disconnect(true);
        return;
      }

      socket.on('join-document', async ({ documentId }: { documentId: string }) => {
        await this.handleJoinDocument(socket, documentId, userId);
      });

      socket.on('leave-document', async ({ documentId }: { documentId: string }) => {
        await this.handleLeaveDocument(socket, documentId, userId);
      });

      socket.on('doc-operation', async ({ documentId, operation }: { documentId: string; operation: any }) => {
        await this.handleOperation(socket, documentId, operation, userId);
      });

      socket.on('cursor-position', ({ documentId, position }: { documentId: string; position: any }) => {
        this.broadcastCursorPosition(socket, documentId, position, userId);
      });

      socket.on('disconnect', async () => {
        await this.handleDisconnect(socket, userId);
      });
    });
  }

  private async handleJoinDocument(socket: Socket, documentId: string, userId: string): Promise<void> {
    await socket.join(`doc:${documentId}`);
    
    if (!this.documentSockets.has(documentId)) {
      this.documentSockets.set(documentId, new Set());
    }
    this.documentSockets.get(documentId)!.add(socket.id);

    if (!this.socketDocuments.has(socket.id)) {
      this.socketDocuments.set(socket.id, new Set());
    }
    this.socketDocuments.get(socket.id)!.add(documentId);

    try {
      await DocumentCollaborator.upsert({
        documentId,
        userId,
        lastActiveAt: new Date()
      });
    } catch (error) {
      console.error('保存协作者信息失败:', error);
    }

    const collaborators = await this.getDocumentCollaborators(documentId, socket.id);
    
    socket.emit('collaborators-update', {
      documentId,
      collaborators
    });

    socket.to(`doc:${documentId}`).emit('user-joined', {
      documentId,
      userId
    });

    const offlineQueue = await this.getOfflineQueue(documentId, socket.id);
    if (offlineQueue.length > 0) {
      socket.emit('offline-operations', {
        documentId,
        operations: offlineQueue
      });
      console.log(`[WebSocket] 向 ${userId} 推送 ${offlineQueue.length} 条离线操作`);
    }
  }

  private async handleLeaveDocument(socket: Socket, documentId: string, userId: string): Promise<void> {
    await socket.leave(`doc:${documentId}`);
    
    this.documentSockets.get(documentId)?.delete(socket.id);
    this.socketDocuments.get(socket.id)?.delete(documentId);

    socket.to(`doc:${documentId}`).emit('user-left', {
      documentId,
      userId
    });
  }

  private async handleOperation(
    socket: Socket, 
    documentId: string, 
    operation: any, 
    userId: string
  ): Promise<void> {
    const isBackground = !socket.request.connection.remoteAddress || 
      socket.connected === false;

    const wrappedOperation: DocumentOperation = {
      type: operation.type || 'operation',
      data: operation.data || operation,
      timestamp: Date.now(),
      userId
    };

    const sockets = this.documentSockets.get(documentId);
    const userCount = sockets?.size || 0;

    if (userCount >= LARGE_DOCUMENT_THRESHOLD) {
      await this.publishToRedis(documentId, wrappedOperation);
    } else {
      if (isBackground) {
        this.queueForBackgroundPush(documentId, wrappedOperation);
      } else {
        await this.broadcastOperation(documentId, wrappedOperation, socket.id);
      }
    }

    await this.bufferForOffline(documentId, wrappedOperation);
  }

  private async publishToRedis(documentId: string, operation: DocumentOperation): Promise<void> {
    const channel = `doc:${documentId}:ops`;
    
    try {
      const encoded = msgpackEncoder.encode(operation);
      await redis.publish(channel, encoded.toString('base64'));
    } catch (error) {
      console.error('[WebSocket] Redis发布失败:', error);
      await this.broadcastOperation(documentId, operation);
    }
  }

  private queueForBackgroundPush(documentId: string, operation: DocumentOperation): void {
    if (!this.backgroundQueues.has(documentId)) {
      this.backgroundQueues.set(documentId, []);
    }
    this.backgroundQueues.get(documentId)!.push(operation);

    if (!this.backgroundTimers.has(documentId)) {
      const timer = setTimeout(() => {
        this.flushBackgroundQueue(documentId);
      }, BACKGROUND_PUSH_INTERVAL);
      this.backgroundTimers.set(documentId, timer);
    }
  }

  private flushBackgroundQueue(documentId: string): void {
    const operations = this.backgroundQueues.get(documentId) || [];
    this.backgroundQueues.delete(documentId);
    this.backgroundTimers.delete(documentId);

    if (operations.length > 0) {
      this.broadcastOperation(documentId, {
        type: 'batch',
        data: operations,
        timestamp: Date.now(),
        userId: 'system'
      });
    }
  }

  private async broadcastOperation(
    documentId: string, 
    operation: DocumentOperation,
    excludeSocketId?: string
  ): Promise<void> {
    if (!this.io) return;

    try {
      const encoded = msgpackEncoder.encode(operation);
      const base64Op = encoded.toString('base64');

      if (excludeSocketId) {
        this.io.to(`doc:${documentId}`).except(excludeSocketId).emit('doc-operation', {
          documentId,
          operation: base64Op,
          compressed: true
        });
      } else {
        this.io.to(`doc:${documentId}`).emit('doc-operation', {
          documentId,
          operation: base64Op,
          compressed: true
        });
      }
    } catch (error) {
      console.error('[WebSocket] 广播失败，使用JSON回退:', error);
      this.io.to(`doc:${documentId}`).emit('doc-operation', {
        documentId,
        operation,
        compressed: false
      });
    }
  }

  private broadcastCursorPosition(
    socket: Socket, 
    documentId: string, 
    position: any, 
    userId: string
  ): void {
    socket.to(`doc:${documentId}`).emit('cursor-update', {
      documentId,
      userId,
      position
    });
  }

  flushBackgroundQueues(socketId: string): void {
    const documents = this.socketDocuments.get(socketId) || new Set();
    for (const docId of documents) {
      this.flushBackgroundQueue(docId);
    }
  }

  private async bufferForOffline(documentId: string, operation: DocumentOperation): Promise<void> {
    const key = `doc:${documentId}:offline:ops`;
    
    try {
      const encoded = msgpackEncoder.encode(operation);
      await redis.rpush(key, encoded.toString('base64'));
      await redis.expire(key, OFFLINE_BUFFER_TTL);
      
      const length = await redis.llen(key);
      if (length > 1000) {
        await redis.ltrim(key, -500, -1);
      }
    } catch (error) {
      console.error('[WebSocket] 离线缓存失败:', error);
    }
  }

  private async getOfflineQueue(documentId: string, socketId: string): Promise<DocumentOperation[]> {
    const key = `doc:${documentId}:offline:ops`;
    
    try {
      const items = await redis.lrange(key, 0, -1);
      return items.map(item => {
        try {
          const decoded = msgpackEncoder.decode(Buffer.from(item, 'base64'));
          return decoded as DocumentOperation;
        } catch {
          return null;
        }
      }).filter(Boolean) as DocumentOperation[];
    } catch (error) {
      console.error('[WebSocket] 获取离线操作失败:', error);
      return [];
    }
  }

  private async getDocumentCollaborators(documentId: string, excludeSocketId?: string): Promise<any[]> {
    const socketIds = this.documentSockets.get(documentId) || new Set();
    const collaborators: any[] = [];

    for (const socketId of socketIds) {
      if (socketId === excludeSocketId) continue;
      
      const socket = this.io?.sockets.sockets.get(socketId);
      if (socket) {
        const userId = (socket as any).userId;
        if (userId) {
          collaborators.push({ userId, socketId });
        }
      }
    }

    return collaborators;
  }

  private async handleDisconnect(socket: Socket, userId: string): Promise<void> {
    const documents = this.socketDocuments.get(socket.id) || new Set();

    for (const docId of documents) {
      this.documentSockets.get(docId)?.delete(socket.id);
      
      socket.to(`doc:${docId}`).emit('user-left', {
        documentId: docId,
        userId
      });
    }

    this.socketDocuments.delete(socket.id);
  }

  async cleanupOldOfflineBuffers(): Promise<void> {
    console.log('[WebSocket] 清理过期离线缓冲区...');
    const keys = await redis.keys('doc:*:offline:ops');
    
    for (const key of keys) {
      const ttl = await redis.ttl(key);
      if (ttl === -1 || ttl > OFFLINE_BUFFER_TTL) {
        await redis.expire(key, OFFLINE_BUFFER_TTL);
      }
    }
  }

  getStats(): {
    totalDocuments: number;
    totalSockets: number;
    backgroundQueues: number;
  } {
    return {
      totalDocuments: this.documentSockets.size,
      totalSockets: this.socketDocuments.size,
      backgroundQueues: this.backgroundQueues.size
    };
  }
}

export const optimizedWebSocketService = new OptimizedWebSocketService();
