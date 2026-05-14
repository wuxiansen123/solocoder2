import { Request, Response } from 'express';
import { Notification } from '../models';
import { Op } from 'sequelize';
import { getIO } from '../socket';

export class NotificationController {
  async getNotifications(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;
    const { page = 1, limit = 20, type, unread } = req.query;

    try {
      const where: any = { userId };

      if (type) {
        where.notificationType = type;
      }

      if (unread === 'true') {
        where.isRead = false;
      }

      const offset = (Number(page) - 1) * Number(limit);

      const { count, rows } = await Notification.findAndCountAll({
        where,
        order: [['createdAt', 'DESC']],
        offset,
        limit: Number(limit)
      });

      const unreadCount = await Notification.count({
        where: { userId, isRead: false }
      });

      const grouped = this.groupByDate(rows);

      res.json({
        success: true,
        data: {
          notifications: rows,
          grouped,
          total: count,
          unreadCount,
          page: Number(page),
          pages: Math.ceil(count / Number(limit))
        }
      });
    } catch (error) {
      console.error('获取通知失败:', error);
      res.status(500).json({ success: false, error: '获取通知失败' });
    }
  }

  private groupByDate(notifications: any[]): any {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    const groups: Record<string, any[]> = {
      '今天': [],
      '昨天': [],
      '本周': [],
      '更早': []
    };

    for (const n of notifications) {
      const created = new Date(n.createdAt);
      created.setHours(0, 0, 0, 0);

      if (created >= today) {
        groups['今天'].push(n);
      } else if (created >= yesterday) {
        groups['昨天'].push(n);
      } else if (created >= weekAgo) {
        groups['本周'].push(n);
      } else {
        groups['更早'].push(n);
      }
    }

    return groups;
  }

  async markAsRead(req: Request, res: Response): Promise<void> {
    const { notificationId } = req.params;
    const userId = (req as any).userId;

    try {
      const notification = await Notification.findOne({
        where: { id: notificationId, userId }
      });

      if (!notification) {
        res.status(404).json({ success: false, error: '通知不存在' });
        return;
      }

      await notification.update({ isRead: true, readAt: new Date() });

      res.json({ success: true });
    } catch (error) {
      console.error('标记已读失败:', error);
      res.status(500).json({ success: false, error: '标记已读失败' });
    }
  }

  async markAllAsRead(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;

    try {
      await Notification.update(
        { isRead: true, readAt: new Date() },
        { where: { userId, isRead: false } }
      );

      res.json({ success: true });
    } catch (error) {
      console.error('标记全部已读失败:', error);
      res.status(500).json({ success: false, error: '标记全部已读失败' });
    }
  }

  async getUnreadCount(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;

    try {
      const count = await Notification.count({
        where: { userId, isRead: false }
      });

      res.json({ success: true, data: { unreadCount: count } });
    } catch (error) {
      console.error('获取未读数量失败:', error);
      res.status(500).json({ success: false, error: '获取未读数量失败' });
    }
  }

  async deleteNotification(req: Request, res: Response): Promise<void> {
    const { notificationId } = req.params;
    const userId = (req as any).userId;

    try {
      const result = await Notification.destroy({
        where: { id: notificationId, userId }
      });

      if (result === 0) {
        res.status(404).json({ success: false, error: '通知不存在' });
        return;
      }

      res.json({ success: true });
    } catch (error) {
      console.error('删除通知失败:', error);
      res.status(500).json({ success: false, error: '删除通知失败' });
    }
  }

  async syncNotifications(req: Request, res: Response): Promise<void> {
    const userId = (req as any).userId;
    const { since } = req.query;

    try {
      const where: any = { userId };
      if (since) {
        where.createdAt = { [Op.gt]: new Date(since as string) };
      }

      const notifications = await Notification.findAll({
        where,
        order: [['createdAt', 'DESC']],
        limit: 50
      });

      res.json({ success: true, data: notifications });
    } catch (error) {
      console.error('同步通知失败:', error);
      res.status(500).json({ success: false, error: '同步通知失败' });
    }
  }
}

export const notificationController = new NotificationController();
