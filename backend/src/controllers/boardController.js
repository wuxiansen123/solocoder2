const boardService = require('../services/boardService');
const { successResponse, errorResponse } = require('../middleware');

const createBoard = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const { name, description, columns } = req.body;

    if (!name) {
      return errorResponse(res, 'Board name is required', 400);
    }

    const board = await boardService.createBoard(req.user.id, teamId, {
      name,
      description,
      columns,
    });

    return successResponse(res, board);
  } catch (err) {
    next(err);
  }
};

const getTeamBoards = async (req, res, next) => {
  try {
    const { teamId } = req.params;

    const boards = await boardService.getTeamBoards(req.user.id, teamId);

    return successResponse(res, boards);
  } catch (err) {
    next(err);
  }
};

const getBoardById = async (req, res, next) => {
  try {
    const { boardId } = req.params;

    const board = await boardService.getBoardById(req.user.id, boardId);

    return successResponse(res, board);
  } catch (err) {
    next(err);
  }
};

const updateBoard = async (req, res, next) => {
  try {
    const { boardId } = req.params;
    const { name, description } = req.body;

    const board = await boardService.updateBoard(req.user.id, boardId, {
      name,
      description,
    });

    return successResponse(res, board);
  } catch (err) {
    next(err);
  }
};

const deleteBoard = async (req, res, next) => {
  try {
    const { boardId } = req.params;

    await boardService.deleteBoard(req.user.id, boardId);

    return successResponse(res, { message: 'Board deleted successfully' });
  } catch (err) {
    next(err);
  }
};

const updateBoardColumns = async (req, res, next) => {
  try {
    const { boardId } = req.params;
    const { columns } = req.body;

    if (!Array.isArray(columns)) {
      return errorResponse(res, 'Columns must be an array', 400);
    }

    const board = await boardService.updateBoardColumns(req.user.id, boardId, columns);

    return successResponse(res, board);
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createBoard,
  getTeamBoards,
  getBoardById,
  updateBoard,
  deleteBoard,
  updateBoardColumns,
};
