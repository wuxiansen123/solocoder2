import { Request, Response } from 'express';
import { Notification, DocumentComment, Document, User, TeamMember } from '../models';
import { Op } from 'sequelize';
import redis from '../config/redis';

const MENTION_MERGE_WINDOW = 5000; // 5秒合并窗口
const CURSOR_CACHE_TTL = 3600;

interface PendingMention {
  docId: string;
  commentId: string;
  mentionedUserIds: string[];
  timestamp: number;
  content: string;
}

class OptimizedNotificationController {
  private pendingMentions: Map<string, PendingMention> = new Map();
  private cleanupTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.startCleanupTimer();
  }

  private startCleanupTimer(): void {
    this.cleanupTimer = setInterval(() => {
      const now = Date.now();
      for (const [key, pending] of this.pendingMentions) {
        if (now - pending.timestamp > MENTION_MERGE_WINDOW) {
          this.processPendingMention(key, pending);
          this.pendingMentions.delete(key);
        }
      }
    }, 1000);
  }

  async createMentionNotification(
    documentId: string,
    commentId: string,
    mentionUserIds: string[],
    authorName: string,
    commentContent: string
  ): Promise<void> {
    const mergeKey = `${documentId}:${commentId}`;
    const existing = this.pendingMentions.get(mergeKey);

    if (existing) {
      const now = Date.now();
      if (now - existing.timestamp < MENTION_MERGE_WINDOW) {
        existing.mentionedUserIds = [...new Set([
          ...existing.mentionedUserIds,
          ...mentionUserIds
        ])];
        existing.timestamp = now;
        return;
      }
    }

    this.pendingMentions.set(mergeKey, {
      docId: documentId,
      commentId,
      mentionedUserIds: mentionUserIds,
      timestamp: Date.now(),
      content: commentContent
    });

    setTimeout(() => {
      const pending = this.pendingMentions.get(mergeKey);
      if (pending) {
        this.processPendingMention(mergeKey, pending);
        this.pendingMentions.delete(mergeKey);
      }
    }, MENTION_MERGE_WINDOW + 100);
  }

  private async processPendingMention(
    key: string,
    pending: PendingMention
  ): Promise<void> {
    if (pending.mentionedUserIds.length === 0) return;

    const doc = await Document.findByPk(pending.docId, {
      attributes: ['id', 'title']
    });

    if (!doc) return;

    const users = await User.findAll({
      where: { id: { [Op.in]: pending.mentionedUserIds } },
      attributes: ['id', 'name']
    });

    const userNames = users.map(u => u.name).join('、');
    const contentSummary = pending.content.substring(0, 100) + 
      (pending.content.length > 100 ? '...' : '');

    for (const userId of pending.mentionedUserIds) {
      await Notification.create({
        userId,
        notificationType: 'mention',
        title: `${userNames}在文档中提到了你`,
        content: `${doc.title || '文档'}: ${contentSummary}`,
        relatedDocumentId: pending.docId,
        relatedCommentId: pending.commentId,
        actionUrl: `/workspace/${pending.docId}#comment-${pending.commentId}`,
        isRead: false,
        extraData: {
          mentionedUsers: userNames,
          documentTitle: doc.title
        }
      });
    }

    console.log(`[通知] 处理合并提及: ${key}, 用户: ${pending.mentionedUserIds.length}`);
  }

  async getNotifications(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;
    const { cursor, limit = 20 } = req.query;

    try {
      const limitNum = Math.min(parseInt(limit as string, 10), 50);
      let lastId = null;

      if (cursor && typeof cursor === 'string') {
        try {
          lastId = parseInt(cursor, 10);
        } catch {
          lastId = null;
        }
      }

      const whereCondition: any = { userId };
      if (lastId) {
        whereCondition.id = { [Op.lt]: lastId };
      }

      const notifications = await Notification.findAll({
        where: whereCondition,
        order: [['createdAt', 'DESC'], ['id', 'DESC']],
        limit: limitNum + 1,
        attributes: [
          'id',
          'notificationType',
          'title',
          'content',
          'createdAt',
          'isRead',
          'actionUrl',
          'relatedDocumentId',
          'relatedCommentId'
        ]
      });

      const hasMore = notifications.length > limitNum;
      const items = hasMore ? notifications.slice(0, -1) : notifications;
      const nextCursor = hasMore ? items[items.length - 1].id : null;

      const unreadCount = await Notification.count({
        where: { userId, isRead: false }
      });

      res.json({
        success: true,
        data: {
          notifications: items,
          hasMore,
          nextCursor,
          unreadCount
        }
      });
    } catch (error) {
      console.error('[通知] 获取列表失败:', error);
      res.status(500).json({
        success: false,
        error: '获取通知失败'
      });
    }
  }

  async getUnreadCount(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;

    try {
      const cacheKey = `notif:unread:${userId}`;
      
      try {
        const cached = await redis.get(cacheKey);
        if (cached) {
          res.json({
            success: true,
            data: { unreadCount: parseInt(cached, 10) }
          });
          return;
        }
      } catch {}

      const unreadCount = await Notification.count({
        where: { userId, isRead: false }
      });

      try {
        await redis.setex(cacheKey, 30, unreadCount.toString());
      } catch {}

      res.json({
        success: true,
        data: { unreadCount }
      });
    } catch (error) {
      console.error('[通知] 获取未读数量失败:', error);
      res.status(500).json({
        success: false,
        error: '获取通知数量失败'
      });
    }
  }

  async markAsRead(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;
    const { notificationId } = req.params;

    try {
      const notification = await Notification.findOne({
        where: { id: notificationId, userId }
      });

      if (!notification) {
        res.status(404).json({
          success: false,
          error: '通知不存在'
        });
        return;
      }

      await notification.update({ isRead: true });

      try {
        await redis.del(`notif:unread:${userId}`);
      } catch {}

      res.json({
        success: true,
        data: { read: true }
      });
    } catch (error) {
      console.error('[通知] 标记已读失败:', error);
      res.status(500).json({
        success: false,
        error: '操作失败'
      });
    }
  }

  async markAllAsRead(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;

    try {
      const count = await Notification.update(
        { isRead: true },
        {
          where: {
            userId,
            isRead: false
          }
        }
      );

      try {
        await redis.del(`notif:unread:${userId}`);
      } catch {}

      res.json({
        success: true,
        data: { readCount: count[0] }
      });
    } catch (error) {
      console.error('[通知] 标记全部已读失败:', error);
      res.status(500).json({
        success: false,
        error: '操作失败'
      });
    }
  }

  async getGroupedNotifications(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;
    const { limit = 50 } = req.query;

    try {
      const notifications = await Notification.findAll({
        where: { userId },
        order: [['createdAt', 'DESC']],
        limit: Math.min(parseInt(limit as string, 10), 100),
        attributes: [
          'id',
          'notificationType',
          'title',
          'content',
          'createdAt',
          'isRead',
          'actionUrl'
        ]
      });

      const now = new Date();
      const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const weekAgo = new Date(today);
      weekAgo.setDate(weekAgo.getDate() - 7);

      const groups: Record<string, typeof notifications> = {
        '今天': [],
        '昨天': [],
        '本周': [],
        '更早': []
      };

      for (const notification of notifications) {
        const created = new Date(notification.createdAt);
        const createdDate = new Date(
          created.getFullYear(),
          created.getMonth(),
          created.getDate()
        );

        if (createdDate >= today) {
          groups['今天'].push(notification);
        } else if (createdDate >= yesterday) {
          groups['昨天'].push(notification);
        } else if (createdDate >= weekAgo) {
          groups['本周'].push(notification);
        } else {
          groups['更早'].push(notification);
        }
      }

      const unreadCount = await Notification.count({
        where: { userId, isRead: false }
      });

      res.json({
        success: true,
        data: {
          groups,
          unreadCount
        }
      });
    } catch (error) {
      console.error('[通知] 获取分组通知失败:', error);
      res.status(500).json({
        success: false,
        error: '获取通知失败'
      });
    }
  }
}

export const optimizedNotificationController = new OptimizedNotificationController();
