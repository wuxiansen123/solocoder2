import { Op, fn, col } from 'sequelize';
import { Document, Operation, DocumentComment, Notification } from '../models';
import redis from '../config/redis';

const PREAGGREGATION_TTL = 300; // 5分钟
const PREAGGREGATION_KEY_PREFIX = 'analytics:preagg';

interface CachedDashboardData {
  totalDocuments: number;
  newThisWeek: number;
  activeContributors: number;
  totalEdits: number;
  editTrend: Array<{ date: string; count: number }>;
  blockDistribution: {
    heading: number;
    paragraph: number;
    list: number;
    code: number;
    image: number;
    other: number;
  };
  topContributors: Array<{ userId: string; name: string; editCount: number }>;
  aggregatedAt: number;
}

class DashboardCacheService {
  async getTeamDashboard(teamId: string): Promise<CachedDashboardData> {
    const cacheKey = `${PREAGGREGATION_KEY_PREFIX}:team:${teamId}`;
    
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }

      const data = await this.computeDashboardStats(teamId);
      await redis.setex(cacheKey, PREAGGREGATION_TTL, JSON.stringify(data));
      
      return data;
    } catch (error) {
      console.error('[仪表盘缓存] 获取失败:', error);
      return this.computeDashboardStats(teamId);
    }
  }

  async computeDashboardStats(teamId: string): Promise<CachedDashboardData> {
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    
    const weekAgo = new Date();
    weekAgo.setDate(weekAgo.getDate() - 7);

    const [
      totalDocs,
      newThisWeek,
      totalEdits,
      weeklyEdits,
      commentsCount
    ] = await Promise.all([
      Document.count({
        where: { teamId, is_deleted: false }
      }),
      Document.count({
        where: {
          teamId,
          is_deleted: false,
          createdAt: { [Op.gte]: weekAgo }
        }
      }),
      Operation.count({
        where: {
          documentId: {
            [Op.in]: Document.unscoped().findAll({
              where: { teamId },
              attributes: ['id']
            }).then(docs => docs.map(d => d.id))
          }
        }
      }),
      Operation.findAll({
        attributes: [
          [fn('DATE', col('createdAt')), 'date'],
          [fn('COUNT', col('id')), 'count']
        ],
        where: {
          createdAt: { [Op.gte]: thirtyDaysAgo }
        },
        group: [fn('DATE', col('createdAt'))],
        order: [[fn('DATE', col('createdAt')), 'ASC']]
      }),
      DocumentComment.count({
        where: {
          documentId: {
            [Op.in]: Document.unscoped().findAll({
              where: { teamId },
              attributes: ['id']
            }).then(docs => docs.map(d => d.id))
          }
        }
      })
    ]);

    const editTrend = this.fillMissingDates(
      weeklyEdits.map((e: any) => ({
        date: e.get('date'),
        count: parseInt(e.get('count'), 10)
      })),
      30
    );

    const activeContributors = await this.getActiveContributors(teamId, weekAgo);

    return {
      totalDocuments: totalDocs,
      newThisWeek: newThisWeek,
      activeContributors: activeContributors.length,
      totalEdits,
      editTrend,
      blockDistribution: {
        heading: 0,
        paragraph: 0,
        list: 0,
        code: 0,
        image: 0,
        other: 0
      },
      topContributors: activeContributors.slice(0, 10),
      aggregatedAt: Date.now()
    };
  }

  private async getActiveContributors(
    teamId: string,
    since: Date
  ): Promise<Array<{ userId: string; name: string; editCount: number }>> {
    const docIds = await Document.findAll({
      where: { teamId },
      attributes: ['id'],
      raw: true
    });

    if (docIds.length === 0) {
      return [];
    }

    const operations = await Operation.findAll({
      attributes: [
        'userId',
        [fn('COUNT', col('id')), 'editCount']
      ],
      where: {
        documentId: { [Op.in]: docIds.map(d => d.id) },
        createdAt: { [Op.gte]: since }
      },
      group: ['userId'],
      order: [[fn('COUNT', col('id')), 'DESC']],
      limit: 20,
      raw: true
    });

    return operations.map((op: any) => ({
      userId: op.userId,
      name: `用户${op.userId.slice(-4)}`,
      editCount: parseInt(op.editCount, 10)
    }));
  }

  private fillMissingDates(
    data: Array<{ date: string; count: number }>,
    days: number
  ): Array<{ date: string; count: number }> {
    const result: Array<{ date: string; count: number }> = [];
    const today = new Date();
    
    for (let i = days - 1; i >= 0; i--) {
      const date = new Date(today);
      date.setDate(date.getDate() - i);
      const dateStr = date.toISOString().split('T')[0];
      
      const existing = data.find(d => d.date === dateStr);
      result.push({
        date: dateStr,
        count: existing?.count || 0
      });
    }
    
    return result;
  }

  async invalidateTeamCache(teamId: string): Promise<void> {
    const cacheKey = `${PREAGGREGATION_KEY_PREFIX}:team:${teamId}`;
    await redis.del(cacheKey);
    console.log(`[仪表盘缓存] 已失效团队缓存: ${teamId}`);
  }

  async runPreAggregationJob(): Promise<void> {
    console.log('[仪表盘预聚合] 开始执行...');

    const teams = await Document.findAll({
      attributes: ['teamId'],
      group: ['teamId'],
      raw: true
    });

    let successCount = 0;

    for (const team of teams) {
      try {
        await this.getTeamDashboard(team.teamId);
        successCount++;
      } catch (error) {
        console.error(`[仪表盘预聚合] 团队 ${team.teamId} 失败:`, error);
      }
    }

    console.log(`[仪表盘预聚合] 完成！成功: ${successCount}, 总计: ${teams.length}`);
  }

  async getPersonalContribution(
    teamId: string,
    userId: string
  ): Promise<{
    createdDocuments: number;
    editCount: number;
    commentsReceived: number;
    consecutiveEditDays: number;
  }> {
    const cacheKey = `${PREAGGREGATION_KEY_PREFIX}:personal:${teamId}:${userId}`;
    
    try {
      const cached = await redis.get(cacheKey);
      if (cached) {
        return JSON.parse(cached);
      }
    } catch (error) {
      console.error('[个人贡献缓存] 获取失败:', error);
    }

    const docIds = await Document.findAll({
      where: { teamId },
      attributes: ['id'],
      raw: true
    }).then(docs => docs.map(d => d.id));

    const [
      createdDocs,
      edits,
      comments,
      editDates
    ] = await Promise.all([
      Document.count({
        where: { teamId, createdBy: userId, is_deleted: false }
      }),
      Operation.count({
        where: { userId, documentId: { [Op.in]: docIds } }
      }),
      DocumentComment.count({
        where: {
          documentId: { [Op.in]: docIds },
          created_by: { [Op.ne]: userId }
        }
      }),
      Operation.findAll({
        attributes: [[fn('DATE', col('createdAt')), 'date']],
        where: { userId, documentId: { [Op.in]: docIds } },
        group: [fn('DATE', col('createdAt'))],
        order: [[fn('DATE', col('createdAt')), 'DESC']],
        raw: true
      })
    ]);

    const consecutiveDays = this.calculateConsecutiveDays(
      editDates.map((d: any) => d.date)
    );

    const result = {
      createdDocuments: createdDocs,
      editCount: edits,
      commentsReceived: comments,
      consecutiveEditDays: consecutiveDays
    };

    try {
      await redis.setex(cacheKey, PREAGGREGATION_TTL, JSON.stringify(result));
    } catch (error) {
      console.error('[个人贡献缓存] 写入失败:', error);
    }

    return result;
  }

  private calculateConsecutiveDays(dates: string[]): number {
    if (dates.length === 0) return 0;

    const sortedDates = [...dates].sort().reverse();
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    let consecutive = 0;
    let currentDate = new Date(today);

    for (let i = 0; i < sortedDates.length; i++) {
      const editDate = new Date(sortedDates[i]);
      editDate.setHours(0, 0, 0, 0);

      const diffDays = Math.floor(
        (currentDate.getTime() - editDate.getTime()) / (1000 * 60 * 60 * 24)
      );

      if (diffDays === 0 || diffDays === 1) {
        consecutive++;
        currentDate = editDate;
      } else {
        break;
      }
    }

    return consecutive;
  }
}

export const dashboardCacheService = new DashboardCacheService();
