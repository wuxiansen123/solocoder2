import { Document } from '../models';
import redis from '../config/redis';

const CACHE_TTL = 3600; // 1小时
const CACHE_KEY_PREFIX = 'doc:tree';

interface CachedDocumentNode {
  id: string;
  title: string;
  parentId: string | null;
  type: 'document' | 'folder';
  createdAt: string;
  updatedAt: string;
}

class DocumentTreeCacheService {
  private invalidatingTeams: Set<string> = new Set();

  async getDocumentTree(teamId: string): Promise<CachedDocumentNode[]> {
    const cacheKey = `${CACHE_KEY_PREFIX}:${teamId}`;
    
    try {
      const cached = await redis.get(cacheKey);
      
      if (cached) {
        return JSON.parse(cached);
      }

      if (this.invalidatingTeams.has(teamId)) {
        return this.fallbackQuery(teamId);
      }

      const docs = await this.fallbackQuery(teamId);
      
      if (docs.length > 0) {
        await redis.setex(cacheKey, CACHE_TTL, JSON.stringify(docs));
      }

      return docs;
    } catch (error) {
      console.error('[缓存] 获取文档树失败:', error);
      return this.fallbackQuery(teamId);
    }
  }

  private async fallbackQuery(teamId: string): Promise<CachedDocumentNode[]> {
    const documents = await Document.findAll({
      where: {
        teamId,
        is_deleted: false
      },
      attributes: ['id', 'title', 'parentId', 'type', 'createdAt', 'lastEditedAt'],
      order: [
        ['type', 'ASC'],
        ['lastEditedAt', 'DESC']
      ]
    });

    return documents.map(doc => ({
      id: doc.id,
      title: doc.title || '未命名文档',
      parentId: doc.parentId,
      type: doc.type || 'document',
      createdAt: doc.createdAt,
      updatedAt: doc.lastEditedAt
    }));
  }

  async invalidateDocument(teamId: string, documentId: string): Promise<void> {
    const cacheKey = `${CACHE_KEY_PREFIX}:${teamId}`;
    await redis.del(cacheKey);
    
    try {
      const doc = await Document.findByPk(documentId);
      if (doc && doc.parentId) {
        const parentCacheKey = `${CACHE_KEY_PREFIX}:${teamId}:parent:${doc.parentId}`;
        await redis.del(parentCacheKey);
      }
    } catch (error) {
      console.error('[缓存] 失效文档失败:', error);
    }

    console.log(`[缓存] 文档树缓存已失效: team=${teamId}, doc=${documentId}`);
  }

  async invalidateTeamTree(teamId: string): Promise<void> {
    if (this.invalidatingTeams.has(teamId)) return;
    
    this.invalidatingTeams.add(teamId);
    
    try {
      const cacheKey = `${CACHE_KEY_PREFIX}:${teamId}`;
      await redis.del(cacheKey);
      
      const pattern = `${CACHE_KEY_PREFIX}:${teamId}:*`;
      const keys = await redis.keys(pattern);
      if (keys.length > 0) {
        await redis.del(...keys);
      }
      
      console.log(`[缓存] 团队文档树缓存已完全失效: team=${teamId}`);
    } catch (error) {
      console.error('[缓存] 失效团队缓存失败:', error);
    } finally {
      setTimeout(() => {
        this.invalidatingTeams.delete(teamId);
      }, 100);
    }
  }

  async warmupTeamTree(teamId: string): Promise<number> {
    console.log(`[缓存] 预热文档树缓存: team=${teamId}`);
    
    try {
      const docs = await this.getDocumentTree(teamId);
      return docs.length;
    } catch (error) {
      console.error('[缓存] 预热失败:', error);
      return 0;
    }
  }

  async getCacheStats(): Promise<{
    hits: number;
    misses: number;
    hitRate: string;
  }> {
    try {
      const info = await redis.info('stats');
      
      const hitMatch = info.match(/keyspace_hits:(\d+)/);
      const missMatch = info.match(/keyspace_misses:(\d+)/);
      
      const hits = hitMatch ? parseInt(hitMatch[1], 10) : 0;
      const misses = missMatch ? parseInt(missMatch[1], 10) : 0;
      const total = hits + misses;
      const hitRate = total > 0 ? ((hits / total) * 100).toFixed(2) + '%' : 'N/A';
      
      return { hits, misses, hitRate };
    } catch (error) {
      console.error('[缓存] 获取统计失败:', error);
      return { hits: 0, misses: 0, hitRate: 'N/A' };
    }
  }

  async clearAllCaches(): Promise<number> {
    const keys = await redis.keys(`${CACHE_KEY_PREFIX}:*`);
    if (keys.length > 0) {
      await redis.del(...keys);
      console.log(`[缓存] 已清除 ${keys.length} 个缓存键`);
    }
    return keys.length;
  }
}

export const documentTreeCacheService = new DocumentTreeCacheService();
