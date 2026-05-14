import { Server as HTTPServer } from 'http';
import { Server, Socket } from 'socket.io';
import { createAdapter } from '@socket.io/redis-adapter';
import { verifySocketToken } from '../middleware/auth';
import { getRedisClient } from '../config/redis';
import {
  Document,
  DocumentVersion,
  DocumentCollaborator,
  Operation,
  User,
} from '../models';
import logger from '../utils/logger';

const COLLABORATOR_COLORS = [
  '#EF4444', '#F97316', '#F59E0B', '#84CC16',
  '#22C55E', '#14B8A6', '#06B6D4', '#3B82F6',
  '#6366F1', '#8B5CF6', '#A855F7', '#EC4899',
];

interface UserInfo {
  id: string;
  email: string;
  name: string;
  color: string;
}

interface DocumentRoom {
  users: Map<string, UserInfo>;
  lastVersion: number;
}

const documentRooms = new Map<string, DocumentRoom>();

const getAvailableColor = (room: DocumentRoom): string => {
  const usedColors = new Set(Array.from(room.users.values()).map((u) => u.color));
  for (const color of COLLABORATOR_COLORS) {
    if (!usedColors.has(color)) {
      return color;
    }
  }
  return COLLABORATOR_COLORS[Math.floor(Math.random() * COLLABORATOR_COLORS.length)];
};

const getRoom = (documentId: string): DocumentRoom => {
  if (!documentRooms.has(documentId)) {
    documentRooms.set(documentId, {
      users: new Map(),
      lastVersion: 0,
    });
  }
  return documentRooms.get(documentId)!;
};

export const createSocketServer = async (httpServer: HTTPServer) => {
  const io = new Server(httpServer, {
    cors: {
      origin: process.env.CLIENT_URL || 'http://localhost:5173',
      credentials: true,
    },
    pingTimeout: 60000,
    pingInterval: 25000,
  });

  try {
    const pubClient = await getRedisClient();
    const subClient = pubClient.duplicate();
    await Promise.all([pubClient.connect(), subClient.connect()]);
    io.adapter(createAdapter(pubClient as any, subClient as any));
    logger.info('Socket.IO with Redis adapter initialized');
  } catch (error) {
    logger.warn('Failed to initialize Redis adapter, using memory adapter:', error);
  }

  io.use(async (socket: Socket, next) => {
    try {
      const token = socket.handshake.auth.token || socket.handshake.query.token;
      if (!token) {
        return next(new Error('Authentication required'));
      }

      const user = await verifySocketToken(token as string);
      (socket as any).user = user;
      next();
    } catch (error) {
      next(new Error('Authentication failed'));
    }
  });

  io.on('connection', (socket: Socket) => {
    const user = (socket as any).user;
    logger.info(`Socket connected: ${user.id} - ${user.name}`);

    socket.on('join-document', async ({ documentId }) => {
      try {
        const document = await Document.findOne({
          where: { id: documentId, is_deleted: false },
        });

        if (!document) {
          socket.emit('error', { message: 'Document not found' });
          return;
        }

        const room = getRoom(documentId);
        const color = getAvailableColor(room);

        room.users.set(user.id, { ...user, color });

        await DocumentCollaborator.upsert({
          document_id: documentId,
          user_id: user.id,
          color,
          last_activity_at: new Date(),
        });

        socket.join(`document:${documentId}`);

        const collaborators = Array.from(room.users.values());

        socket.emit('joined-document', {
          documentId,
          collaborators,
          currentVersion: room.lastVersion,
        });

        socket.to(`document:${documentId}`).emit('user-joined', {
          user: { ...user, color },
          documentId,
        });

        logger.info(`User ${user.id} joined document ${documentId}`);
      } catch (error) {
        logger.error('Error joining document:', error);
        socket.emit('error', { message: 'Failed to join document' });
      }
    });

    socket.on('leave-document', async ({ documentId }) => {
      try {
        const room = documentRooms.get(documentId);
        if (room) {
          room.users.delete(user.id);

          if (room.users.size === 0) {
            documentRooms.delete(documentId);
          }
        }

        await DocumentCollaborator.destroy({
          where: { document_id: documentId, user_id: user.id },
        });

        socket.leave(`document:${documentId}`);

        io.to(`document:${documentId}`).emit('user-left', {
          userId: user.id,
          documentId,
        });

        logger.info(`User ${user.id} left document ${documentId}`);
      } catch (error) {
        logger.error('Error leaving document:', error);
      }
    });

    socket.on('cursor-update', ({ documentId, position }) => {
      const room = documentRooms.get(documentId);
      if (!room) return;

      socket.to(`document:${documentId}`).emit('cursor-moved', {
        userId: user.id,
        position,
        documentId,
      });
    });

    socket.on('selection-update', ({ documentId, selection }) => {
      socket.to(`document:${documentId}`).emit('selection-changed', {
        userId: user.id,
        selection,
        documentId,
      });
    });

    socket.on('document-operation', async ({ documentId, operation, version }) => {
      try {
        const room = getRoom(documentId);

        if (version !== room.lastVersion) {
          const latestOperations = await Operation.findAll({
            where: {
              document_id: documentId,
              version: {
                [Symbol('gt') as any]: version,
              },
            },
            order: [['version', 'ASC']],
          });

          if (latestOperations.length > 0) {
            const transformedOp = transformOperation(operation, latestOperations);

            if (!transformedOp) {
              socket.emit('operation-conflict', {
                message: 'There is a conflict. Please refresh to see the latest changes.',
              });
              return;
            }

            operation = transformedOp;
          }
        }

        const newVersion = room.lastVersion + 1;

        await Operation.create({
          document_id: documentId,
          user_id: user.id,
          operation_type: operation.type,
          operation_data: operation,
          version: newVersion,
        });

        room.lastVersion = newVersion;

        io.to(`document:${documentId}`).emit('operation-applied', {
          userId: user.id,
          operation,
          version: newVersion,
          documentId,
        });

        if (operation.type === 'insert' || operation.type === 'delete' || operation.type === 'update') {
          const document = await Document.findOne({ where: { id: documentId } });
          if (document) {
            await document.update({
              last_edited_by: user.id,
              last_edited_at: new Date(),
            });
          }
        }

        logger.debug(`Operation applied to document ${documentId}, version ${newVersion}`);
      } catch (error) {
        logger.error('Error processing operation:', error);
        socket.emit('error', { message: 'Failed to process operation' });
      }
    });

    socket.on('save-document', async ({ documentId, content }) => {
      try {
        const document = await Document.findOne({
          where: { id: documentId, is_deleted: false },
        });

        if (!document) {
          socket.emit('error', { message: 'Document not found' });
          return;
        }

        const maxVersion = await Operation.max('version', {
          where: { document_id: documentId },
        });

        await DocumentVersion.create({
          document_id: documentId,
          version: (maxVersion as number) || 0 + 1,
          content,
          created_by: user.id,
        });

        await document.update({
          content,
          last_edited_by: user.id,
          last_edited_at: new Date(),
        });

        socket.emit('document-saved', {
          documentId,
          savedAt: new Date().toISOString(),
        });

        logger.info(`Document ${documentId} saved by ${user.id}`);
      } catch (error) {
        logger.error('Error saving document:', error);
        socket.emit('error', { message: 'Failed to save document' });
      }
    });

    socket.on('request-reconnect', async ({ documentId, lastVersion }) => {
      try {
        const missedOperations = await Operation.findAll({
          where: {
            document_id: documentId,
            version: {
              [Symbol('gt') as any]: lastVersion,
            },
          },
          order: [['version', 'ASC']],
        });

        const collaborators = await DocumentCollaborator.findAll({
          where: { document_id: documentId },
          include: [
            {
              model: User,
              as: 'User',
              attributes: ['id', 'email', 'name'],
            },
          ],
        });

        socket.emit('reconnect-sync', {
          documentId,
          operations: missedOperations,
          collaborators: collaborators.map((c) => ({
            id: (c as any).User.id,
            name: (c as any).User.name,
            email: (c as any).User.email,
            color: c.color,
          })),
        });
      } catch (error) {
        logger.error('Error reconnecting:', error);
      }
    });

    socket.on('disconnect', async () => {
      logger.info(`Socket disconnected: ${user.id}`);

      for (const [documentId, room] of documentRooms.entries()) {
        if (room.users.has(user.id)) {
          room.users.delete(user.id);

          if (room.users.size === 0) {
            documentRooms.delete(documentId);
          }

          await DocumentCollaborator.destroy({
            where: { document_id: documentId, user_id: user.id },
          });

          io.to(`document:${documentId}`).emit('user-left', {
            userId: user.id,
            documentId,
          });
        }
      }
    });
  });

  logger.info('Socket.IO server initialized');
  return io;
};

const transformOperation = (
  newOp: any,
  existingOps: any[]
): any | null => {
  let transformed = { ...newOp };

  for (const opWrapper of existingOps) {
    const existing = opWrapper.operation_data;

    if (existing.type === 'insert' && newOp.type === 'insert') {
      if (existing.path === transformed.path && existing.index <= transformed.index) {
        transformed.index += 1;
      }
    } else if (existing.type === 'delete' && newOp.type === 'insert') {
      if (existing.path === transformed.path && existing.index < transformed.index) {
        transformed.index -= 1;
      }
    } else if (existing.type === 'insert' && newOp.type === 'delete') {
      if (existing.path === transformed.path && existing.index < transformed.index) {
        transformed.index += 1;
      } else if (
        existing.path === transformed.path &&
        existing.index === transformed.index
      ) {
        return null;
      }
    } else if (existing.type === 'delete' && newOp.type === 'delete') {
      if (existing.path === transformed.path && existing.index < transformed.index) {
        transformed.index -= 1;
      } else if (
        existing.path === transformed.path &&
        existing.index === transformed.index
      ) {
        return null;
      }
    } else if (existing.type === 'update' && newOp.type === 'update') {
      if (existing.path === transformed.path) {
        transformed.properties = {
          ...existing.properties,
          ...transformed.properties,
        };
      }
    }
  }

  return transformed;
};
