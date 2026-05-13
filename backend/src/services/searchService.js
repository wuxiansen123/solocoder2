const { Op, literal } = require('sequelize');
const { Card, Tag, CardTag, Board, BoardColumn } = require('../models');
const redisClient = require('../config/redis');
const logger = require('../utils/logger');

class SearchService {
  async searchCards(boardId, query, options = {}) {
    if (!query || query.trim().length === 0) {
      return { cards: [], total: 0 };
    }

    const searchQuery = query.trim();
    const { limit = 50, offset = 0 } = options;

    const tsQuery = this.buildTsQuery(searchQuery);

    const where = {
      boardId,
      deletedAt: null,
      [Op.and]: [
        literal(`search_vector @@ to_tsquery('simple', :tsQuery)`),
      ],
    };

    const replacements = { tsQuery };

    try {
      const { count, rows } = await Card.findAndCountAll({
        where,
        replacements,
        include: [
          {
            model: Tag,
            through: { attributes: [] },
          },
          {
            model: BoardColumn,
            attributes: ['id', 'name'],
          },
        ],
        order: [
          [literal(`ts_rank(search_vector, to_tsquery('simple', :tsQuery))`), 'DESC'],
          ['updatedAt', 'DESC'],
        ],
        limit,
        offset,
      });

      const cards = rows.map((card) => {
        const plainCard = card.toJSON();
        plainCard.highlight = {
          title: this.highlightText(plainCard.title, searchQuery),
          description: plainCard.description
            ? this.highlightText(plainCard.description, searchQuery)
            : null,
        };
        return plainCard;
      });

      return { cards, total: count };
    } catch (err) {
      logger.error('Search failed:', err);
      return this.fallbackSearch(boardId, query, options);
    }
  }

  buildTsQuery(query) {
    const terms = query
      .split(/\s+/)
      .filter((t) => t.length > 0)
      .map((t) => `${t}:*`)
      .join(' & ');

    return terms || query;
  }

  highlightText(text, query) {
    if (!text) return text;

    const terms = query
      .split(/\s+/)
      .filter((t) => t.length > 0)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));

    if (terms.length === 0) return text;

    const pattern = new RegExp(`(${terms.join('|')})`, 'gi');

    let result = text;
    let count = 0;
    const maxHighlights = 10;

    result = result.replace(pattern, (match) => {
      if (count >= maxHighlights) return match;
      count++;
      return `<mark>${match}</mark>`;
    });

    return result;
  }

  async fallbackSearch(boardId, query, options = {}) {
    const searchPattern = `%${query}%`;
    const { limit = 50, offset = 0 } = options;

    const { count, rows } = await Card.findAndCountAll({
      where: {
        boardId,
        deletedAt: null,
        [Op.or]: [
          { title: { [Op.iLike]: searchPattern } },
          { description: { [Op.iLike]: searchPattern } },
        ],
      },
      include: [
        {
          model: Tag,
          through: { attributes: [] },
        },
      ],
      order: [['updatedAt', 'DESC']],
      limit,
      offset,
    });

    const cards = rows.map((card) => {
      const plainCard = card.toJSON();
      plainCard.highlight = {
        title: this.highlightText(plainCard.title, query),
        description: plainCard.description
          ? this.highlightText(plainCard.description, query)
          : null,
      };
      return plainCard;
    });

    return { cards, total: count };
  }

  async getSuggestions(boardId, prefix, userId, limit = 5) {
    if (!prefix || prefix.length < 2) {
      return [];
    }

    const searchPattern = `${prefix}%`;

    const titles = await Card.findAll({
      attributes: ['title'],
      where: {
        boardId,
        deletedAt: null,
        title: { [Op.iLike]: searchPattern },
      },
      limit: limit * 2,
      order: [['updatedAt', 'DESC']],
    });

    const tags = await Tag.findAll({
      attributes: ['name'],
      where: {
        boardId,
        name: { [Op.iLike]: searchPattern },
      },
      limit,
    });

    const suggestions = new Set();

    titles.forEach((c) => suggestions.add(c.title));
    tags.forEach((t) => suggestions.add(`#${t.name}`));

    const recentSearches = await this.getSearchHistory(userId, boardId, 5);
    recentSearches.forEach((s) => {
      if (s.toLowerCase().startsWith(prefix.toLowerCase())) {
        suggestions.add(s);
      }
    });

    return Array.from(suggestions).slice(0, limit);
  }

  async saveSearchHistory(userId, query, boardId, resultCount = 0) {
    if (!query || query.trim().length === 0) return;

    const searchKey = `search:history:${userId}`;
    const now = Date.now();

    try {
      await redisClient.zadd(searchKey, now, JSON.stringify({
        query: query.trim(),
        boardId,
        resultCount,
        timestamp: now,
      }));

      await redisClient.zremrangebyrank(searchKey, 0, -21);
      await redisClient.expire(searchKey, 7 * 24 * 60 * 60);
    } catch (err) {
      logger.error('Failed to save search history:', err);
    }
  }

  async getSearchHistory(userId, boardId = null, limit = 20) {
    const searchKey = `search:history:${userId}`;

    try {
      const history = await redisClient.zrevrange(searchKey, 0, limit - 1);

      const parsed = history
        .map((item) => {
          try {
            return JSON.parse(item);
          } catch {
            return { query: item };
          }
        });

      if (boardId) {
        return parsed
          .filter((h) => !h.boardId || h.boardId === boardId)
          .map((h) => h.query);
      }

      return parsed.map((h) => h.query);
    } catch (err) {
      logger.error('Failed to get search history:', err);
      return [];
    }
  }

  async clearSearchHistory(userId) {
    const searchKey = `search:history:${userId}`;
    await redisClient.del(searchKey);
  }
}

module.exports = new SearchService();
