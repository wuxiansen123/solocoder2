const { Board, BoardColumn, TeamMember, User, Tag } = require('../models');
const { AppError } = require('../middleware');
const sequelize = require('../config/database');
const { Op } = require('sequelize');

const getTeamRole = async (userId, teamId) => {
  const member = await TeamMember.findOne({
    where: { userId, teamId },
  });
  return member ? member.role : null;
};

const createBoard = async (userId, teamId, { name, description, columns }) => {
  const role = await getTeamRole(userId, teamId);

  if (!role) {
    throw new AppError('Team not found or access denied', 404);
  }

  if (role !== 'admin' && role !== 'editor') {
    throw new AppError('Insufficient permissions', 403);
  }

  const board = await Board.create({
    teamId,
    creatorId: userId,
    name,
    description,
  });

  const defaultColumns = columns || [
    { name: '待处理', position: 0, color: '#9ca3af' },
    { name: '进行中', position: 1, color: '#3b82f6' },
    { name: '审核中', position: 2, color: '#f59e0b' },
    { name: '已完成', position: 3, color: '#10b981' },
  ];

  for (const col of defaultColumns) {
    await BoardColumn.create({
      boardId: board.id,
      name: col.name,
      position: col.position,
      color: col.color,
      wipLimit: col.wipLimit,
    });
  }

  return getBoardById(userId, board.id);
};

const getTeamBoards = async (userId, teamId) => {
  const role = await getTeamRole(userId, teamId);

  if (!role) {
    throw new AppError('Team not found or access denied', 404);
  }

  const boards = await Board.findAll({
    where: { teamId },
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: BoardColumn,
        as: 'boardColumns',
        order: [['position', 'ASC']],
      },
    ],
    order: [['createdAt', 'DESC']],
  });

  return boards.map((board) => ({
    ...board.toJSON(),
    role,
  }));
};

const getBoardById = async (userId, boardId) => {
  const board = await Board.findOne({
    where: { id: boardId },
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: BoardColumn,
        as: 'boardColumns',
        order: [['position', 'ASC']],
      },
      {
        model: Tag,
        as: 'tags',
      },
    ],
  });

  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);

  if (!role) {
    throw new AppError('Access denied', 403);
  }

  return {
    ...board.toJSON(),
    role,
  };
};

const updateBoard = async (userId, boardId, { name, description }) => {
  const board = await Board.findByPk(boardId);

  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);

  if (role !== 'admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  await board.update({ name, description });

  return getBoardById(userId, boardId);
};

const deleteBoard = async (userId, boardId) => {
  const board = await Board.findByPk(boardId);

  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);

  if (role !== 'admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  await board.destroy();
  return true;
};

const updateBoardColumns = async (userId, boardId, columns) => {
  const board = await Board.findByPk(boardId);

  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);

  if (role !== 'admin') {
    throw new AppError('Insufficient permissions', 403);
  }

  const transaction = await sequelize.transaction();

  try {
    const existingColumns = await BoardColumn.findAll({
      where: { boardId },
      transaction,
    });

    const existingIds = new Set(existingColumns.map((c) => c.id));
    const newIds = new Set(columns.filter((c) => c.id).map((c) => c.id));

    for (const column of existingColumns) {
      if (!newIds.has(column.id)) {
        await column.destroy({ transaction });
      }
    }

    for (let i = 0; i < columns.length; i++) {
      const col = columns[i];
      if (col.id && existingIds.has(col.id)) {
        await BoardColumn.update(
          {
            name: col.name,
            position: i,
            wipLimit: col.wipLimit || null,
            color: col.color,
          },
          { where: { id: col.id }, transaction }
        );
      } else {
        await BoardColumn.create(
          {
            boardId,
            name: col.name,
            position: i,
            wipLimit: col.wipLimit || null,
            color: col.color,
          },
          { transaction }
        );
      }
    }

    await transaction.commit();
    return getBoardById(userId, boardId);
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
};

module.exports = {
  createBoard,
  getTeamBoards,
  getBoardById,
  updateBoard,
  deleteBoard,
  updateBoardColumns,
  getTeamRole,
};
