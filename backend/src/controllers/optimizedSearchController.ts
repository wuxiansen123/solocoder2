import { Request, Response } from 'express';
import { elasticsearchService } from '../services/elasticsearchService';
import { Document } from '../models';
import { Op, Sequelize } from 'sequelize';

class OptimizedSearchController {
  async search(req: Request, res: Response): Promise<void> {
    const { query, scope = 'all', page = 1, limit = 20 } = req.query;
    const teamId = (req as any).teamId;
    const userId = (req as any).userId;

    if (!query || typeof query !== 'string' || query.trim().length < 2) {
      res.status(400).json({
        success: false,
        error: '搜索关键词至少需要2个字符'
      });
      return;
    }

    const searchQuery = query.trim();
    const pageNum = parseInt(page as string, 10);
    const limitNum = parseInt(limit as string, 10);

    try {
      const esResult = await elasticsearchService.search(
        teamId,
        searchQuery,
        {
          scope: scope as 'all' | 'title' | 'content' | 'comments',
          page: pageNum,
          limit: limitNum
        }
      );

      if (!esResult.fallback) {
        res.json({
          success: true,
          data: esResult.data,
          searchEngine: 'elasticsearch'
        });
        return;
      }

      const fallbackResult = await this.fallbackSearch(
        teamId,
        searchQuery,
        scope as string,
        pageNum,
        limitNum
      );

      res.json({
        success: true,
        data: fallbackResult,
        searchEngine: 'postgres'
      });
    } catch (error) {
      console.error('[搜索] 搜索失败:', error);
      res.status(500).json({
        success: false,
        error: '搜索服务暂时不可用'
      });
    }
  }

  private async fallbackSearch(
    teamId: string,
    query: string,
    scope: string,
    page: number,
    limit: number
  ): Promise<{
    results: Array<{ id: string; title: string; highlight?: string; score: number }>;
    total: number;
    page: number;
    pages: number;
  }> {
    const offset = (page - 1) * limit;

    const searchConditions: any = {
      teamId,
      is_deleted: false
    };

    const titleMatch = { title: { [Op.iLike]: `%${query}%` } };
    const contentMatch = {
      content: Sequelize.where(
        Sequelize.cast(Sequelize.col('content'), 'TEXT'),
        { [Op.iLike]: `%${query}%` }
      )
    };

    if (scope === 'title') {
      searchConditions[Op.or] = [titleMatch];
    } else if (scope === 'content') {
      searchConditions[Op.or] = [contentMatch];
    } else {
      searchConditions[Op.or] = [titleMatch, contentMatch];
    }

    const { count, rows } = await Document.findAndCountAll({
      where: searchConditions,
      attributes: ['id', 'title', 'content', 'lastEditedAt'],
      order: [['lastEditedAt', 'DESC']],
      offset,
      limit
    });

    const results = rows.map(doc => {
      const contentStr = JSON.stringify(doc.content || '');
      let highlight = '';
      
      const titleMatch = doc.title?.toLowerCase().includes(query.toLowerCase());
      if (titleMatch) {
        highlight = `<mark>${query}</mark>`;
      }
      
      const contentIndex = contentStr.toLowerCase().indexOf(query.toLowerCase());
      if (contentIndex !== -1) {
        const start = Math.max(0, contentIndex - 50);
        const end = Math.min(contentStr.length, contentIndex + query.length + 50);
        highlight = '...' + contentStr.substring(start, end) + '...';
        highlight = highlight.replace(
          new RegExp(query, 'gi'),
          `<mark>${query}</mark>`
        );
      }

      return {
        id: doc.id,
        title: doc.title || '未命名文档',
        highlight,
        score: 1
      };
    });

    return {
      results,
      total: count,
      page,
      pages: Math.ceil(count / limit)
    };
  }

  async reindexAll(req: Request, res: Response): Promise<void> {
    const teamId = (req as any).teamId;

    try {
      const documents = await Document.findAll({
        where: { teamId, is_deleted: false }
      });

      for (const doc of documents) {
        await elasticsearchService.queueIndexTask(doc.id);
      }

      res.json({
        success: true,
        data: {
          queued: documents.length,
          message: `${documents.length} 篇文档已加入索引队列`
        }
      });
    } catch (error) {
      console.error('[搜索] 重建索引失败:', error);
      res.status(500).json({
        success: false,
        error: '重建索引失败'
      });
    }
  }

  async searchSuggestions(req: Request, res: Response): Promise<void> {
    const { query } = req.query;
    const teamId = (req as any).teamId;

    if (!query || typeof query !== 'string' || query.length < 2) {
      res.json({ success: true, data: { suggestions: [] } });
      return;
    }

    try {
      const documents = await Document.findAll({
        where: {
          teamId,
          is_deleted: false,
          title: { [Op.iLike]: `${query}%` }
        },
        attributes: ['id', 'title'],
        limit: 10
      });

      const suggestions = documents.map(doc => ({
        id: doc.id,
        text: doc.title || '',
        type: 'document'
      }));

      res.json({
        success: true,
        data: { suggestions }
      });
    } catch (error) {
      console.error('[搜索建议] 查询失败:', error);
      res.json({ success: true, data: { suggestions: [] } });
    }
  }
}

export const optimizedSearchController = new OptimizedSearchController();
