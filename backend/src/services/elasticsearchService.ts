import { Client } from '@elastic/elasticsearch';
import redis from '../config/redis';
import { Document, DocumentComment } from '../models';

const ELASTICSEARCH_URL = process.env.ELASTICSEARCH_URL || 'http://localhost:9200';
const ES_INDEX = 'documents';

class ElasticsearchService {
  private client: Client | null = null;
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;

    try {
      this.client = new Client({ node: ELASTICSEARCH_URL });
      await this.ensureIndexExists();
      this.initialized = true;
      console.log('[Elasticsearch] 连接成功');
    } catch (error) {
      console.warn('[Elasticsearch] 连接失败，使用备用搜索方案:', error.message);
      this.client = null;
    }
  }

  async ensureIndex(): Promise<void> {
    await this.init();
    await this.ensureIndexExists();
  }

  private async ensureIndexExists(): Promise<void> {
    if (!this.client) return;

    const exists = await this.client.indices.exists({ index: ES_INDEX });
    
    if (!exists) {
      await this.client.indices.create({
        index: ES_INDEX,
        settings: {
          number_of_shards: 1,
          number_of_replicas: 0,
          analysis: {
            tokenizer: {
              ik_max_word: {
                type: 'ik_max_word'
              },
              ik_smart: {
                type: 'ik_smart'
              },
              pinyin_tokenizer: {
                type: 'pinyin',
                keep_first_letter: true,
                keep_separate_first_letter: false,
                keep_full_pinyin: true,
                none_Chinese_pinyin: true,
                limit_first_letter_length: 16
              }
            },
            analyzer: {
              ik_index: {
                type: 'custom',
                tokenizer: 'ik_max_word'
              },
              ik_search: {
                type: 'custom',
                tokenizer: 'ik_smart'
              },
              pinyin_analyzer: {
                type: 'custom',
                tokenizer: 'pinyin_tokenizer'
              }
            }
          }
        },
        mappings: {
          properties: {
            id: { type: 'keyword' },
            title: {
              type: 'text',
              analyzer: 'ik_index',
              search_analyzer: 'ik_search',
              fields: {
                pinyin: {
                  type: 'text',
                  analyzer: 'pinyin_analyzer',
                  search_analyzer: 'pinyin_analyzer'
                }
              }
            },
            content: {
              type: 'text',
              analyzer: 'ik_index',
              search_analyzer: 'ik_search'
            },
            comments: {
              type: 'text',
              analyzer: 'ik_index',
              search_analyzer: 'ik_search'
            },
            teamId: { type: 'keyword' },
            creatorId: { type: 'keyword' },
            createdAt: { type: 'date' },
            updatedAt: { type: 'date' },
            isDeleted: { type: 'boolean' }
          }
        }
      });

      console.log('[Elasticsearch] 索引创建成功');
    }
  }

  async indexDocument(document: Document): Promise<void> {
    if (!this.client) {
      await this.queueIndexTask(document.id);
      return;
    }

    try {
      const comments = await DocumentComment.findAll({
        where: { documentId: document.id, isResolved: false },
        attributes: ['content']
      });

      const commentsText = comments.map(c => c.content).join(' ');

      await this.client.index({
        index: ES_INDEX,
        id: document.id,
        body: {
          id: document.id,
          title: document.title || '',
          content: this.extractTextFromContent(document.content),
          comments: commentsText,
          teamId: document.teamId,
          creatorId: document.createdBy,
          createdAt: document.createdAt,
          updatedAt: document.lastEditedAt,
          isDeleted: document.is_deleted
        }
      });

      console.log(`[Elasticsearch] 文档索引完成: ${document.id}`);
    } catch (error) {
      console.error('[Elasticsearch] 索引失败:', error);
      await this.queueIndexTask(document.id);
    }
  }

  private extractTextFromContent(content: any): string {
    if (!content) return '';
    
    let text = '';
    const blocks = Array.isArray(content) ? content : content.blocks || [];
    
    for (const block of blocks) {
      if (block.content) {
        if (typeof block.content === 'string') {
          text += block.content + ' ';
        } else if (Array.isArray(block.content)) {
          text += block.content
            .map((c: any) => c.text || '')
            .join(' ') + ' ';
        }
      }
    }
    
    return text;
  }

  async queueIndexTask(documentId: string): Promise<void> {
    await redis.rpush('es:index:queue', JSON.stringify({
      documentId,
      timestamp: Date.now()
    }));
  }

  async removeDocument(documentId: string): Promise<void> {
    if (!this.client) return;

    try {
      await this.client.delete({
        index: ES_INDEX,
        id: documentId
      });
    } catch (error) {
      if (error.meta?.body?.status !== 404) {
        console.error('[Elasticsearch] 删除索引失败:', error);
      }
    }
  }

  async search(
    teamId: string,
    query: string,
    options: {
      scope?: 'all' | 'title' | 'content' | 'comments';
      page?: number;
      limit?: number;
    } = {}
  ): Promise<{
    success: boolean;
    data: {
      results: Array<{
        id: string;
        title: string;
        highlight?: string;
        score: number;
      }>;
      total: number;
      page: number;
      pages: number;
    };
    fallback: boolean;
  }> {
    const { scope = 'all', page = 1, limit = 20 } = options;
    const from = (page - 1) * limit;

    if (!this.client) {
      return {
        success: true,
        data: {
          results: [],
          total: 0,
          page,
          pages: 0
        },
        fallback: true
      };
    }

    try {
      const searchQuery: any = {
        bool: {
          must: [],
          filter: [
            { term: { teamId } },
            { term: { isDeleted: false } }
          ]
        }
      };

      if (scope === 'all') {
        searchQuery.bool.must.push({
          multi_match: {
            query,
            fields: ['title^3', 'title.pinyin^2', 'content', 'comments'],
            fuzziness: 'AUTO'
          }
        });
      } else if (scope === 'title') {
        searchQuery.bool.must.push({
          match: {
            title: {
              query,
              fuzziness: 'AUTO'
            }
          }
        });
      } else if (scope === 'content') {
        searchQuery.bool.must.push({
          match: {
            content: {
              query,
              fuzziness: 'AUTO'
            }
          }
        });
      } else if (scope === 'comments') {
        searchQuery.bool.must.push({
          match: {
            comments: {
              query,
              fuzziness: 'AUTO'
            }
          }
        });
      }

      const response = await this.client.search({
        index: ES_INDEX,
        from,
        size: limit,
        query: searchQuery,
        highlight: {
          pre_tags: ['<mark>'],
          post_tags: ['</mark>'],
          fields: {
            title: { fragment_size: 100 },
            content: { fragment_size: 100, number_of_fragments: 2 },
            comments: { fragment_size: 100 }
          }
        },
        _source: ['id', 'title']
      });

      const hits = response.hits.hits as any[];
      const total = typeof response.hits.total === 'number' 
        ? response.hits.total 
        : (response.hits.total as any).value;

      const results = hits.map(hit => ({
        id: hit._source.id,
        title: hit._source.title,
        highlight: this.formatHighlight(hit.highlight),
        score: hit._score
      }));

      return {
        success: true,
        data: {
          results,
          total,
          page,
          pages: Math.ceil(total / limit)
        },
        fallback: false
      };
    } catch (error) {
      console.error('[Elasticsearch] 搜索失败:', error);
      return {
        success: true,
        data: {
          results: [],
          total: 0,
          page,
          pages: 0
        },
        fallback: true
      };
    }
  }

  private formatHighlight(highlight: any): string {
    if (!highlight) return '';

    const parts: string[] = [];
    
    if (highlight.title) {
      parts.push(highlight.title.join('...'));
    }
    if (highlight.content) {
      parts.push(highlight.content.join('...'));
    }
    if (highlight.comments) {
      parts.push(highlight.comments.join('...'));
    }

    return parts.join(' ... ');
  }

  async processQueue(): Promise<{ processed: number; failed: number }> {
    let processed = 0;
    let failed = 0;

    while (true) {
      const task = await redis.lpop('es:index:queue');
      if (!task) break;

      try {
        const { documentId } = JSON.parse(task);
        const document = await Document.findByPk(documentId);
        
        if (document) {
          await this.indexDocument(document);
          processed++;
        }
      } catch (error) {
        console.error('[Elasticsearch] 处理队列任务失败:', error);
        failed++;
        await redis.rpush('es:index:failed', task);
      }
    }

    if (processed > 0) {
      console.log(`[Elasticsearch] 队列处理完成: 成功${processed}, 失败${failed}`);
    }

    return { processed, failed };
  }

  async retryFailedTasks(): Promise<void> {
    const failedTask = await redis.lpop('es:index:failed');
    if (failedTask) {
      await redis.rpush('es:index:queue', failedTask);
    }
  }
}

export const elasticsearchService = new ElasticsearchService();
