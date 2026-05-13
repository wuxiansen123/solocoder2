const auditService = require('../services/auditService');

exports.getBoardLogs = async (req, res) => {
  try {
    const { boardId } = req.params;
    const { page = 1, limit = 50, action, actorId, startDate, endDate } = req.query;

    const filters = {
      boardId,
      action: action || undefined,
      actorId: actorId || undefined,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
    };

    const result = await auditService.getBoardLogs(boardId, {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getCardLogs = async (req, res) => {
  try {
    const { cardId } = req.params;
    const { page = 1, limit = 50 } = req.query;

    const result = await auditService.getCardLogs(cardId, {
      page: parseInt(page, 10),
      limit: parseInt(limit, 10),
    });

    res.json({
      success: true,
      data: result,
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};
