const searchService = require('../services/searchService');

exports.searchCards = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { q, page = 1, limit = 50 } = req.query;
    const userId = req.user?.id;

    if (!q || q.trim().length === 0) {
      return res.json({
        success: true,
        data: { cards: [], total: 0, suggestions: [] },
      });
    }

    const offset = (parseInt(page, 10) - 1) * parseInt(limit, 10);
    const result = await searchService.searchCards(boardId, q, {
      offset,
      limit: parseInt(limit, 10),
    });

    const suggestions = await searchService.getSuggestions(boardId, q, userId, 5);

    if (userId) {
      await searchService.saveSearchHistory(userId, q, boardId, result.total);
    }

    res.json({
      success: true,
      data: {
        cards: result.cards,
        total: result.total,
        suggestions,
        pagination: {
          page: parseInt(page, 10),
          limit: parseInt(limit, 10),
          total: result.total,
          totalPages: Math.ceil(result.total / parseInt(limit, 10)),
        },
      },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getSuggestions = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { q } = req.query;
    const userId = req.user?.id;

    if (!q || q.length < 2) {
      return res.json({
        success: true,
        data: { suggestions: [] },
      });
    }

    const suggestions = await searchService.getSuggestions(boardId, q, userId, 8);

    res.json({
      success: true,
      data: { suggestions },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getSearchHistory = async (req, res) => {
  try {
    const { boardId } = req.params;
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: '需要登录',
      });
    }

    const history = await searchService.getSearchHistory(userId, boardId, 20);

    res.json({
      success: true,
      data: { history },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.clearSearchHistory = async (req, res) => {
  try {
    const userId = req.user?.id;

    if (!userId) {
      return res.status(401).json({
        success: false,
        error: '需要登录',
      });
    }

    await searchService.clearSearchHistory(userId);

    res.json({
      success: true,
      data: { message: '搜索历史已清除' },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};
