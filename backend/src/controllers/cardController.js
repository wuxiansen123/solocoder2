const cardService = require('../services/cardService');
const { successResponse, errorResponse } = require('../middleware');

const createCard = async (req, res, next) => {
  try {
    const { boardId } = req.params;
    const {
      columnId,
      title,
      description,
      priority,
      dueDate,
      assigneeId,
      tagIds,
    } = req.body;

    if (!columnId || !title) {
      return errorResponse(res, 'Column ID and title are required', 400);
    }

    const card = await cardService.createCard(req.user.id, boardId, {
      columnId,
      title,
      description,
      priority,
      dueDate,
      assigneeId,
      tagIds,
    }, req);

    return successResponse(res, card);
  } catch (err) {
    next(err);
  }
};

const getCardById = async (req, res, next) => {
  try {
    const { cardId } = req.params;

    const card = await cardService.getCardById(req.user.id, cardId);

    return successResponse(res, card);
  } catch (err) {
    next(err);
  }
};

const updateCard = async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const {
      title,
      description,
      priority,
      dueDate,
      assigneeId,
      tagIds,
      version,
    } = req.body;

    try {
      const card = await cardService.updateCard(req.user.id, cardId, {
        title,
        description,
        priority,
        dueDate,
        assigneeId,
        tagIds,
        version,
      }, req);

      return successResponse(res, card, card.version);
    } catch (conflictErr) {
      if (conflictErr.isConflict) {
        return res.status(409).json({
          success: false,
          error: conflictErr.message,
          data: conflictErr.latestCard,
        });
      }
      throw conflictErr;
    }
  } catch (err) {
    next(err);
  }
};

const moveCard = async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const { columnId, position } = req.body;

    if (!columnId || position === undefined) {
      return errorResponse(res, 'Column ID and position are required', 400);
    }

    const card = await cardService.moveCard(req.user.id, cardId, columnId, position, req);

    return successResponse(res, card, card.version);
  } catch (err) {
    next(err);
  }
};

const deleteCard = async (req, res, next) => {
  try {
    const { cardId } = req.params;

    await cardService.deleteCard(req.user.id, cardId, req);

    return successResponse(res, { message: 'Card deleted successfully' });
  } catch (err) {
    next(err);
  }
};

const getBoardCards = async (req, res, next) => {
  try {
    const { boardId } = req.params;

    const filters = {
      search: req.query.search,
      assigneeIds: req.query.assigneeIds ? req.query.assigneeIds.split(',') : undefined,
      tagIds: req.query.tagIds ? req.query.tagIds.split(',') : undefined,
      priorities: req.query.priorities ? req.query.priorities.split(',') : undefined,
      dueDateStart: req.query.dueDateStart,
      dueDateEnd: req.query.dueDateEnd,
    };

    Object.keys(filters).forEach(
      (key) => filters[key] === undefined && delete filters[key]
    );

    const cards = await cardService.getBoardCards(req.user.id, boardId, filters);

    return successResponse(res, cards);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createCard,
  getCardById,
  updateCard,
  moveCard,
  deleteCard,
  getBoardCards,
};
