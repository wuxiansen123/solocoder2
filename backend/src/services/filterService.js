const { UserFilter, Board } = require('../models');
const { AppError } = require('../middleware');
const { getTeamRole } = require('./boardService');

const MAX_FILTERS_PER_USER = 10;

const saveFilter = async (userId, boardId, { name, criteria, isDefault }) => {
  const board = await Board.findByPk(boardId);
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);
  if (!role) {
    throw new AppError('Access denied', 403);
  }

  const existingFilter = await UserFilter.findOne({
    where: { userId, boardId, name },
  });

  if (existingFilter) {
    throw new AppError('Filter with this name already exists', 409);
  }

  const filterCount = await UserFilter.count({
    where: { userId, boardId },
  });

  if (filterCount >= MAX_FILTERS_PER_USER) {
    throw new AppError(`Maximum ${MAX_FILTERS_PER_USER} filters allowed`, 400);
  }

  if (isDefault) {
    await UserFilter.update(
      { isDefault: false },
      { where: { userId, boardId } }
    );
  }

  return UserFilter.create({
    userId,
    boardId,
    name,
    criteria,
    isDefault,
  });
};

const getUserFilters = async (userId, boardId) => {
  const board = await Board.findByPk(boardId);
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);
  if (!role) {
    throw new AppError('Access denied', 403);
  }

  return UserFilter.findAll({
    where: { userId, boardId },
    order: [['isDefault', 'DESC'], ['createdAt', 'ASC']],
  });
};

const updateFilter = async (userId, filterId, { name, criteria, isDefault }) => {
  const filter = await UserFilter.findByPk(filterId);
  if (!filter) {
    throw new AppError('Filter not found', 404);
  }

  if (filter.userId !== userId) {
    throw new AppError('Access denied', 403);
  }

  if (isDefault) {
    await UserFilter.update(
      { isDefault: false },
      { where: { userId: filter.userId, boardId: filter.boardId } }
    );
  }

  await filter.update({
    name: name || filter.name,
    criteria: criteria || filter.criteria,
    isDefault: isDefault !== undefined ? isDefault : filter.isDefault,
  });

  return filter;
};

const deleteFilter = async (userId, filterId) => {
  const filter = await UserFilter.findByPk(filterId);
  if (!filter) {
    throw new AppError('Filter not found', 404);
  }

  if (filter.userId !== userId) {
    throw new AppError('Access denied', 403);
  }

  await filter.destroy();
  return true;
};

module.exports = {
  saveFilter,
  getUserFilters,
  updateFilter,
  deleteFilter,
  MAX_FILTERS_PER_USER,
};
