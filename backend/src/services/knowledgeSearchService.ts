import { Op, QueryTypes } from 'sequelize';
import sequelize from '../config/database';
import KnowledgeArticle from '../models/KnowledgeArticle';

// 简单的中文分词实现（基于jieba的简化版本，不依赖外部库）
class SimpleChineseTokenizer {
  // 常用中文停止词
  private stopWords = new Set([
    '的', '了', '和', '是', '就', '都', '而', '及', '与', '或',
    '在', '对', '对于', '关于', '把', '被', '给', '到', '从',
    '向', '往', '朝', '沿着', '按着', '随着', '按照', '依照',
    '根据', '据', '以', '因', '因为', '由于', '既然', '所以',
    '因此', '因而', '从而', '那么', '就', '便', '才', '于是',
    '然后', '后来', '接着', '最后', '第一', '首先', '其次',
    '我', '你', '他', '她', '它', '我们', '你们', '他们', '她们',
    '这', '那', '这个', '那个', '这些', '那些', '这里', '那里',
    '什么', '怎么', '怎样', '为什么', '哪里', '谁', '哪', '几',
    '吗', '呢', '吧', '啊', '哦', '嗯', '呀', '哇', '哈',
    '一个', '一些', '一种', '一部分', '之一', '全部', '所有',
    '如何', '进行', '使用', '方法', '问题', '解决', '处理',
    '可以', '能够', '应该', '必须', '需要', '可能', '是否',
  ]);

  // 按单个汉字拆分（简单但有效的中文搜索方式）
  tokenizeByCharacter(text: string): string[] {
    const cleanText = text.toLowerCase().replace(/[^\w\u4e00-\u9fa5]/g, ' ');
    const tokens: string[] = [];
    
    for (const char of cleanText) {
      if (char.trim() && !this.stopWords.has(char)) {
        tokens.push(char);
      }
    }
    
    return [...new Set(tokens)];
  }

  // 按N-gram分词（n=2时效果较好）
  tokenizeByNGram(text: string, n: number = 2): string[] {
    const cleanText = text.toLowerCase().replace(/[^\w\u4e00-\u9fa5]/g, ' ');
    const tokens: string[] = [];
    
    for (let i = 0; i <= cleanText.length - n; i++) {
      const gram = cleanText.substring(i, i + n).trim();
      if (gram.length === n && !this.stopWords.has(gram)) {
        tokens.push(gram);
      }
    }
    
    // 同时也提取英文单词
    const wordMatches = cleanText.match(/[a-zA-Z]+/g) || [];
    for (const word of wordMatches) {
      if (word.length > 1 && !this.stopWords.has(word)) {
        tokens.push(word);
      }
    }
    
    return [...new Set(tokens)];
  }

  // 提取搜索关键词（混合方法）
  extractKeywords(query: string): string[] {
    // 对于短查询，使用2-gram
    if (query.length <= 10) {
      return this.tokenizeByNGram(query, 2);
    }
    // 对于长查询，使用单字 + 2-gram
    return [...this.tokenizeByCharacter(query), ...this.tokenizeByNGram(query, 2)].slice(0, 50);
  }
}

const tokenizer = new SimpleChineseTokenizer();

export class KnowledgeSearchService {
  // 检查PostgreSQL是否支持中文全文搜索（zhparser扩展）
  async checkChineseSearchSupport(): Promise<boolean> {
    try {
      // 检查zhparser扩展是否存在
      const result = await sequelize.query(
        "SELECT 1 FROM pg_extension WHERE extname = 'zhparser'",
        { type: QueryTypes.SELECT }
      );
      
      if (result.length === 0) {
        console.warn('zhparser扩展未安装，将使用应用层分词方案');
        return false;
      }

      // 检查中文搜索配置是否存在
      const configResult = await sequelize.query(
        "SELECT 1 FROM pg_ts_config WHERE cfgname = 'chinese'",
        { type: QueryTypes.SELECT }
      );

      return configResult.length > 0;
    } catch (error) {
      console.warn('检查中文搜索支持失败:', error);
      return false;
    }
  }

  // 使用PostgreSQL中文全文搜索（zhparser）
  async searchWithPostgreSQL(query: string, limit: number = 20): Promise<KnowledgeArticle[]> {
    try {
      // 使用plainto_tsquery进行简单搜索
      const searchQuery = `
        SELECT 
          ka.*,
          ts_rank(ka.search_vector, plainto_tsquery('chinese', :query)) as rank
        FROM knowledge_articles ka
        WHERE 
          ka.status = 'published'
          AND ka.search_vector @@ plainto_tsquery('chinese', :query)
        ORDER BY rank DESC, ka.updated_at DESC
        LIMIT :limit
      `;

      const results = await sequelize.query(searchQuery, {
        replacements: { query, limit },
        type: QueryTypes.SELECT,
        model: KnowledgeArticle,
      });

      return results as KnowledgeArticle[];
    } catch (error) {
      console.error('PostgreSQL中文搜索失败，回退到ILIKE方案:', error);
      return this.searchWithILike(query, limit);
    }
  }

  // 使用ILIKE + 应用层分词方案（备选方案）
  async searchWithILike(query: string, limit: number = 20): Promise<KnowledgeArticle[]> {
    const keywords = tokenizer.extractKeywords(query);
    
    if (keywords.length === 0) {
      // 如果没有提取到关键词，直接使用原始查询
      return KnowledgeArticle.findAll({
        where: {
          status: 'published',
          [Op.or]: [
            { title: { [Op.iLike]: `%${query}%` } },
            { content: { [Op.iLike]: `%${query}%` } },
          ],
        },
        order: [['updatedAt', 'DESC']],
        limit,
      });
    }

    // 构建AND条件：所有关键词必须出现在标题或内容中
    const conditions = keywords.map((keyword) => ({
      [Op.or]: [
        { title: { [Op.iLike]: `%${keyword}%` } },
        { content: { [Op.iLike]: `%${keyword}%` } },
      ],
    }));

    return KnowledgeArticle.findAll({
      where: {
        status: 'published',
        [Op.and]: conditions,
      },
      order: [['updatedAt', 'DESC']],
      limit,
    });
  }

  // 主搜索方法
  async search(query: string, limit: number = 20): Promise<KnowledgeArticle[]> {
    if (!query.trim()) {
      return KnowledgeArticle.findAll({
        where: { status: 'published' },
        order: [['updatedAt', 'DESC']],
        limit,
      });
    }

    // 检查是否支持PostgreSQL中文全文搜索
    const supportsChineseSearch = await this.checkChineseSearchSupport();
    
    if (supportsChineseSearch) {
      return this.searchWithPostgreSQL(query, limit);
    } else {
      return this.searchWithILike(query, limit);
    }
  }

  // 为所有现有文章更新search_vector（维护用）
  async updateSearchVectors(): Promise<{ updated: number; failed: number }> {
    const articles = await KnowledgeArticle.findAll({
      attributes: ['id', 'title', 'content'],
    });

    let updated = 0;
    let failed = 0;

    for (const article of articles) {
      try {
        await sequelize.query(
          `UPDATE knowledge_articles 
           SET search_vector = to_tsvector('chinese', COALESCE(:title, '') || ' ' || COALESCE(:content, ''))
           WHERE id = :id`,
          {
            replacements: {
              title: article.title,
              content: article.content,
              id: article.id,
            },
            type: QueryTypes.UPDATE,
          }
        );
        updated++;
      } catch (error) {
        console.error(`更新文章 ${article.id} 的search_vector失败:`, error);
        failed++;
      }
    }

    return { updated, failed };
  }

  // 根据分类搜索
  async searchByCategory(
    categoryId: string,
    query: string,
    limit: number = 20
  ): Promise<KnowledgeArticle[]> {
    const results = await this.search(query, limit);
    return results.filter((article) => article.categoryId === categoryId);
  }

  // 相关文章推荐
  async getRelatedArticles(
    articleId: string,
    limit: number = 5
  ): Promise<KnowledgeArticle[]> {
    const article = await KnowledgeArticle.findByPk(articleId);
    if (!article) return [];

    // 使用标题中的关键词搜索相关文章
    const results = await this.search(article.title, limit + 1);
    // 排除自身
    return results.filter((a) => a.id !== articleId).slice(0, limit);
  }
}

export const knowledgeSearchService = new KnowledgeSearchService();
