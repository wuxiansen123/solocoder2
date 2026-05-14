import { Request, Response } from 'express';
import { Document, DocumentVersion, Operation, TeamMember, DocumentComment } from '../models';
import { Op, literal } from 'sequelize';

export class AnalyticsController {
  async getTeamDashboard(req: Request, res: Response): Promise<void> {
    const { teamId } = req.params;
    const userId = (req as any).userId;

    try {
      const member = await TeamMember.findOne({
        where: { teamId, userId }
      });

      if (!member) {
        res.status(403).json({ success: false, error: '无权访问此团队数据' });
        return;
      }

      const [
        totalDocs,
        weeklyNewDocs,
        dailyEdits,
        activeMembers,
        topContributors,
        blockTypeStats,
        personalStats
      ] = await Promise.all([
        this.getTotalDocuments(teamId),
        this.getWeeklyNewDocuments(teamId),
        this.getDailyEdits(teamId),
        this.getActiveMembers(teamId),
        this.getTopContributors(teamId),
        this.getBlockTypeStats(teamId),
        this.getPersonalStats(teamId, userId)
      ]);

      res.json({
        success: true,
        data: {
          overview: {
            totalDocuments: totalDocs,
            weeklyNewDocuments: weeklyNewDocs,
            activeMembers,
            totalEdits: dailyEdits.reduce((sum, d) => sum + d.count, 0)
          },
          charts: {
            dailyEdits,
            blockTypeDistribution: blockTypeStats,
            topContributors
          },
          personalStats
        }
      });
    } catch (error) {
      console.error('获取团队仪表盘数据失败:', error);
      res.status(500).json({ success: false, error: '获取团队仪表盘数据失败' });
    }
  }

  private async getTotalDocuments(teamId: string): Promise<number> {
    return Document.count({
      where: { teamId, is_deleted: false }
    });
  }

  private async getWeeklyNewDocuments(teamId: string): Promise<number> {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    return Document.count({
      where: {
        teamId,
        is_deleted: false,
        createdAt: { [Op.gte]: weekAgo }
      }
    });
  }

  private async getDailyEdits(teamId: string): Promise<{ date: string; count: number }[]> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const results = await Operation.findAll({
      attributes: [
        [literal(`DATE(created_at)`), 'date'],
        [literal('COUNT(*)'), 'count']
      ],
      where: {
        created_at: { [Op.gte]: thirtyDaysAgo }
      },
      include: [
        {
          association: 'document',
          attributes: [],
          where: { teamId, is_deleted: false },
          required: true
        }
      ],
      group: [literal(`DATE(created_at)`)],
      order: [[literal(`DATE(created_at)`), 'ASC']]
    });

    return results.map((r: any) => ({
      date: r.dataValues.date,
      count: parseInt(r.dataValues.count, 10)
    }));
  }

  private async getActiveMembers(teamId: string): Promise<number> {
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const results = await Operation.findAll({
      attributes: ['userId'],
      where: {
        created_at: { [Op.gte]: weekAgo }
      },
      include: [
        {
          association: 'document',
          attributes: [],
          where: { teamId, is_deleted: false },
          required: true
        }
      ],
      group: ['userId']
    });

    return results.length;
  }

  private async getTopContributors(teamId: string): Promise<{ userId: string; name: string; editCount: number }[]> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const results = await Operation.findAll({
      attributes: [
        'userId',
        [literal('COUNT(*)'), 'editCount']
      ],
      where: {
        created_at: { [Op.gte]: thirtyDaysAgo }
      },
      include: [
        {
          association: 'document',
          attributes: [],
          where: { teamId, is_deleted: false },
          required: true
        },
        {
          association: 'user',
          attributes: ['id', 'name', 'avatarUrl']
        }
      ],
      group: ['userId', 'user.id'],
      order: [[literal('COUNT(*)'), 'DESC']],
      limit: 10
    });

    return results.map((r: any) => ({
      userId: r.userId,
      name: (r as any).user?.name || '未知用户',
      avatarUrl: (r as any).user?.avatarUrl,
      editCount: parseInt(r.dataValues.editCount, 10)
    }));
  }

  private async getBlockTypeStats(teamId: string): Promise<{ type: string; count: number }[]> {
    const blockTypeMap = new Map<string, number>();

    const docs = await Document.findAll({
      where: { teamId, is_deleted: false },
      attributes: ['content'],
      limit: 1000
    });

    for (const doc of docs) {
      const content = doc.content || [];
      for (const block of content) {
        const type = block.type || 'paragraph';
        blockTypeMap.set(type, (blockTypeMap.get(type) || 0) + 1);
      }
    }

    const blockTypeLabels: Record<string, string> = {
      'paragraph': '段落',
      'heading1': '一级标题',
      'heading2': '二级标题',
      'heading3': '三级标题',
      'heading4': '四级标题',
      'heading5': '五级标题',
      'heading6': '六级标题',
      'bulleted-list': '无序列表',
      'numbered-list': '有序列表',
      'checkbox': '待办清单',
      'quote': '引用',
      'code': '代码块',
      'table': '表格',
      'divider': '分割线',
      'image': '图片',
      'math': '数学公式',
      'diagram': '流程图',
      'embed': '网页嵌入',
      'video': '视频'
    };

    return Array.from(blockTypeMap.entries())
      .map(([type, count]) => ({
        type: blockTypeLabels[type] || type,
        count
      }))
      .sort((a, b) => b.count - a.count);
  }

  private async getPersonalStats(teamId: string, userId: string): Promise<any> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const [createdDocs, edits, receivedComments, streak] = await Promise.all([
      Document.count({
        where: {
          teamId,
          is_deleted: false,
          createdBy: userId
        }
      }),
      Operation.count({
        where: {
          userId,
          created_at: { [Op.gte]: thirtyDaysAgo }
        },
        include: [{
          association: 'document',
          attributes: [],
          where: { teamId, is_deleted: false },
          required: true
        }]
      }),
      DocumentComment.count({
        where: {
          createdBy: { [Op.ne]: userId },
          deleted_at: { [Op.is]: null }
        },
        include: [{
          association: 'document',
          attributes: [],
          where: { teamId, is_deleted: false },
          required: true
        }]
      }),
      this.getConsecutiveEditDays(userId, teamId)
    ]);

    return {
      createdDocuments: createdDocs,
      editsIn30Days: edits,
      receivedComments,
      consecutiveEditDays: streak
    };
  }

  private async getConsecutiveEditDays(userId: string, teamId: string): Promise<number> {
    const operations = await Operation.findAll({
      attributes: [[literal(`DATE(created_at)`), 'editDate']],
      where: { userId },
      include: [{
        association: 'document',
        attributes: [],
        where: { teamId, is_deleted: false },
        required: true
      }],
      group: [literal(`DATE(created_at)`)],
      order: [[literal(`DATE(created_at)`), 'DESC']],
      limit: 60
    });

    if (operations.length === 0) return 0;

    const editDates = operations.map((o: any) => new Date(o.dataValues.editDate));
    
    let streak = 1;
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let currentDate = today;
    
    for (let i = 0; i < editDates.length; i++) {
      const editDate = editDates[i];
      editDate.setHours(0, 0, 0, 0);
      
      const dayDiff = Math.floor((currentDate.getTime() - editDate.getTime()) / (1000 * 60 * 60 * 24));
      
      if (dayDiff === 0 || dayDiff === 1) {
        if (i > 0) streak++;
        currentDate = editDate;
      } else {
        break;
      }
    }

    return streak;
  }

  async getDocumentActivity(req: Request, res: Response): Promise<void> {
    const { documentId } = req.params;

    try {
      const [editCount, versionCount, commentCount, recentEdits] = await Promise.all([
        Operation.count({ where: { documentId } }),
        DocumentVersion.count({ where: { documentId } }),
        DocumentComment.count({ where: { documentId } }),
        DocumentVersion.findAll({
          where: { documentId },
          include: [{
            association: 'creator',
            attributes: ['id', 'name', 'avatarUrl']
          }],
          order: [['createdAt', 'DESC']],
          limit: 10
        })
      ]);

      res.json({
        success: true,
        data: {
          editCount,
          versionCount,
          commentCount,
          recentEdits
        }
      });
    } catch (error) {
      console.error('获取文档活跃度失败:', error);
      res.status(500).json({ success: false, error: '获取文档活跃度失败' });
    }
  }
}

export const analyticsController = new AnalyticsController();
