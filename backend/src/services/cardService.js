const {
  Card,
  CardTag,
  BoardColumn,
  User,
  Tag,
  Comment,
  Attachment,
  CardActivity,
  Board,
} = require('../models');
const { AppError } = require('../middleware');
const sequelize = require('../config/database');
const { Op } = require('sequelize');
const { getTeamRole } = require('./boardService');
const automationService = require('./automationService');
const auditService = require('./auditService');
const { cacheService, CACHE_KEYS, CACHE_TTL } = require('./cacheService');

const PAGE_SIZE = 50;

const canEditCard = (role) => {
  return role === 'admin' || role === 'editor';
};

const checkWIPLimit = async (columnId, excludeCardId = null) => {
  const column = await BoardColumn.findByPk(columnId);

  if (!column || !column.wipLimit) {
    return true;
  }

  const count = await Card.count({
    where: {
      columnId,
      id: { [Op.ne]: excludeCardId },
    },
  });

  return count < column.wipLimit;
};

const triggerAutomationRules = async (triggerType, card, context = {}, depth = 0) => {
  try {
    const board = await Board.findByPk(card.boardId);
    if (!board) return;

    const rules = await automationService.getRulesByScope(board.teamId, card.boardId);
    const applicableRules = rules.filter((r) => r.triggerType === triggerType);

    for (const rule of applicableRules) {
      try {
        await automationService.executeRule(rule, card, context, depth);
      } catch (err) {
        console.error('Rule execution error:', err);
      }
    }
  } catch (err) {
    console.error('Automation trigger error:', err);
  }
};

const invalidateBoardCache = async (boardId) => {
  await cacheService.invalidateBoardCache(boardId);
};

const getCardById = async (userId, cardId) => {
  const card = await Card.findOne({
    where: { id: cardId },
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: User,
        as: 'assignee',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: BoardColumn,
        as: 'column',
      },
      {
        model: Tag,
        as: 'tags',
        through: { attributes: [] },
      },
    ],
  });

  if (!card) {
    throw new AppError('Card not found', 404);
  }

  return card;
};

const getCardWithDetails = async (userId, cardId) => {
  const card = await Card.findOne({
    where: { id: cardId },
    include: [
      {
        model: User,
        as: 'creator',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: User,
        as: 'assignee',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: BoardColumn,
        as: 'column',
      },
      {
        model: Tag,
        as: 'tags',
        through: { attributes: [] },
      },
      {
        model: Comment,
        as: 'comments',
        where: { parentId: null },
        required: false,
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'avatarUrl'],
          },
          {
            model: Comment,
            as: 'replies',
            include: [
              {
                model: User,
                as: 'user',
                attributes: ['id', 'name', 'email', 'avatarUrl'],
              },
            ],
          },
        ],
      },
      {
        model: Attachment,
        as: 'attachments',
      },
      {
        model: CardActivity,
        as: 'activities',
        limit: 20,
        order: [['createdAt', 'DESC']],
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'avatarUrl'],
          },
        ],
      },
    ],
  });

  if (!card) {
    throw new AppError('Card not found', 404);
  }

  return card;
};

const createCard = async (userId, boardId, cardData, req) => {
  const board = await Board.findByPk(boardId);
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);
  if (!role) {
    throw new AppError('Access denied', 403);
  }

  if (!canEditCard(role)) {
    throw new AppError('Insufficient permissions', 403);
  }

  const column = await BoardColumn.findOne({
    where: { boardId, id: cardData.columnId },
  });

  if (!column) {
    throw new AppError('Column not found in this board', 400);
  }

  const canAdd = await checkWIPLimit(cardData.columnId);
  if (!canAdd) {
    throw new AppError('Cannot add card: WIP limit reached for this column', 400);
  }

  const maxPosition = await Card.max('position', {
    where: { columnId: cardData.columnId },
  });

  const transaction = await sequelize.transaction();

  try {
    const card = await Card.create(
      {
        boardId,
        columnId: cardData.columnId,
        creatorId: userId,
        assigneeId: cardData.assigneeId,
        title: cardData.title,
        description: cardData.description,
        priority: cardData.priority || 'medium',
        dueDate: cardData.dueDate,
        position: (maxPosition || 0) + 1,
      },
      { transaction }
    );

    if (cardData.tagIds && cardData.tagIds.length > 0) {
      for (const tagId of cardData.tagIds) {
        await CardTag.create(
          { cardId: card.id, tagId },
          { transaction }
        );
      }
    }

    await CardActivity.create(
      {
        cardId: card.id,
        userId,
        action: 'create',
        newValues: {
          title: card.title,
          columnId: card.columnId,
        },
      },
      { transaction }
    );

    await transaction.commit();

    await invalidateBoardCache(boardId);

    await auditService.log('card_created', {
      targetType: 'card',
      targetId: card.id,
      changes: {
        title: { from: null, to: card.title },
        description: { from: null, to: card.description || null },
        columnId: { from: null, to: card.columnId },
      },
    }, req);

    const fullCard = await getCardById(userId, card.id);
    triggerAutomationRules('card_created', fullCard, {}, 0);

    return fullCard;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
};

const updateCard = async (userId, cardId, updateData, req) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role || !canEditCard(role)) {
    throw new AppError('Insufficient permissions', 403);
  }

  if (updateData.version !== undefined && updateData.version !== card.version) {
    const latestCard = await getCardById(userId, cardId);
    throw {
      isConflict: true,
      message: 'Card has been modified by another user',
      latestCard,
    };
  }

  const oldValues = card.toJSON();

  const updateFields = {
    title: updateData.title,
    description: updateData.description,
    priority: updateData.priority,
    dueDate: updateData.dueDate,
    assigneeId: updateData.assigneeId,
    version: card.version + 1,
  };

  Object.keys(updateFields).forEach(
    (key) => updateFields[key] === undefined && delete updateFields[key]
  );

  const transaction = await sequelize.transaction();

  try {
    await card.update(updateFields, { transaction });

    if (updateData.tagIds !== undefined) {
      await CardTag.destroy({
        where: { cardId },
        transaction,
      });

      for (const tagId of updateData.tagIds) {
        await CardTag.create({ cardId, tagId }, { transaction });
      }
    }

    await CardActivity.create(
      {
        cardId,
        userId,
        action: 'update',
        oldValues: {
          title: oldValues.title,
          description: oldValues.description,
          priority: oldValues.priority,
          dueDate: oldValues.dueDate,
          assigneeId: oldValues.assigneeId,
        },
        newValues: updateFields,
      },
      { transaction }
    );

    await transaction.commit();

    await invalidateBoardCache(card.boardId);

    const changes = {};
    if (updateFields.title !== undefined) {
      changes.title = { from: oldValues.title, to: updateFields.title };
    }
    if (updateFields.description !== undefined) {
      changes.description = { from: oldValues.description, to: updateFields.description };
    }
    if (updateFields.priority !== undefined) {
      changes.priority = { from: oldValues.priority, to: updateFields.priority };
    }
    if (updateFields.dueDate !== undefined) {
      changes.dueDate = { from: oldValues.dueDate, to: updateFields.dueDate };
    }
    if (updateFields.assigneeId !== undefined) {
      changes.assigneeId = { from: oldValues.assigneeId, to: updateFields.assigneeId };
    }

    if (Object.keys(changes).length > 0) {
      await auditService.log('card_updated', {
        targetType: 'card',
        targetId: cardId,
        changes,
      }, req);
    }

    const fullCard = await getCardById(userId, cardId);
    triggerAutomationRules('card_updated', fullCard, {}, 0);

    return fullCard;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
};

const moveCard = async (userId, cardId, newColumnId, newPosition, req) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role || !canEditCard(role)) {
    throw new AppError('Insufficient permissions', 403);
  }

  const oldColumnId = card.columnId;

  if (newColumnId !== oldColumnId) {
    const canMove = await checkWIPLimit(newColumnId, cardId);
    if (!canMove) {
      throw new AppError('Cannot move card: WIP limit reached for target column', 400);
    }
  }

  const transaction = await sequelize.transaction();

  try {
    const cardsInColumn = await Card.findAll({
      where: { columnId: newColumnId, id: { [Op.ne]: cardId } },
      order: [['position', 'ASC']],
      transaction,
    });

    const newPos = Math.max(0, Math.min(newPosition, cardsInColumn.length));

    for (let i = newPos; i < cardsInColumn.length; i++) {
      await cardsInColumn[i].update(
        { position: i + 2 },
        { transaction }
      );
    }

    await card.update(
      {
        columnId: newColumnId,
        position: newPos + 1,
        version: card.version + 1,
      },
      { transaction }
    );

    if (newColumnId !== oldColumnId) {
      const oldCards = await Card.findAll({
        where: { columnId: oldColumnId },
        order: [['position', 'ASC']],
        transaction,
      });

      for (let i = 0; i < oldCards.length; i++) {
        await oldCards[i].update({ position: i + 1 }, { transaction });
      }
    }

    await CardActivity.create(
      {
        cardId,
        userId,
        action: 'move',
        oldValues: { columnId: oldColumnId },
        newValues: { columnId: newColumnId, position: newPos + 1 },
      },
      { transaction }
    );

    await transaction.commit();

    await invalidateBoardCache(card.boardId);

    await auditService.log('card_moved', {
      targetType: 'card',
      targetId: cardId,
      changes: {
        columnId: { from: oldColumnId, to: newColumnId },
        position: { from: card.position, to: newPos + 1 },
      },
    }, req);

    const fullCard = await getCardById(userId, cardId);
    triggerAutomationRules('card_moved', fullCard, { oldColumnId }, 0);

    return fullCard;
  } catch (err) {
    await transaction.rollback();
    throw err;
  }
};

const deleteCard = async (userId, cardId, req) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role || !canEditCard(role)) {
    throw new AppError('Insufficient permissions', 403);
  }

  const cardData = card.toJSON();

  await auditService.log('card_deleted', {
    targetType: 'card',
    targetId: cardId,
    changes: {
      title: { from: cardData.title, to: null },
      description: { from: cardData.description, to: null },
      columnId: { from: cardData.columnId, to: null },
    },
  }, req);

  await card.destroy();
  await invalidateBoardCache(card.boardId);
  return true;
};

const getBoardCards = async (userId, boardId, filters = {}, cursor = null, limit = PAGE_SIZE) => {
  const board = await Board.findByPk(boardId);
  if (!board) {
    throw new AppError('Board not found', 404);
  }

  const role = await getTeamRole(userId, board.teamId);
  if (!role) {
    throw new AppError('Access denied', 403);
  }

  const cacheKey = CACHE_KEYS.BOARD_WITH_CARDS(boardId);

  if (!cursor && Object.keys(filters).length === 0) {
    const cached = await cacheService.get(cacheKey);
    if (cached) {
      return {
        cards: cached,
        nextCursor: null,
        hasMore: false,
      };
    }
  }

  const whereClause = { boardId };

  if (cursor) {
    const cursorCard = await Card.findByPk(cursor);
    if (cursorCard) {
      whereClause.id = { [Op.gt]: cursor };
    }
  }

  if (filters.assigneeIds && filters.assigneeIds.length > 0) {
    whereClause.assigneeId = { [Op.in]: filters.assigneeIds };
  }

  if (filters.priorities && filters.priorities.length > 0) {
    whereClause.priority = { [Op.in]: filters.priorities };
  }

  if (filters.dueDateStart || filters.dueDateEnd) {
    whereClause.dueDate = {};
    if (filters.dueDateStart) {
      whereClause.dueDate[Op.gte] = new Date(filters.dueDateStart);
    }
    if (filters.dueDateEnd) {
      whereClause.dueDate[Op.lte] = new Date(filters.dueDateEnd);
    }
  }

  if (filters.search) {
    whereClause[Op.or] = [
      { title: { [Op.iLike]: `%${filters.search}%` } },
      { description: { [Op.iLike]: `%${filters.search}%` } },
    ];
  }

  const include = [
    {
      model: User,
      as: 'creator',
      attributes: ['id', 'name', 'email', 'avatarUrl'],
    },
    {
      model: User,
      as: 'assignee',
      attributes: ['id', 'name', 'email', 'avatarUrl'],
    },
    {
      model: Tag,
      as: 'tags',
      through: { attributes: [] },
    },
  ];

  let cards = await Card.findAll({
    where: whereClause,
    include,
    order: [
      ['columnId', 'ASC'],
      ['position', 'ASC'],
      ['id', 'ASC'],
    ],
    limit: limit + 1,
  });

  if (filters.tagIds && filters.tagIds.length > 0) {
    const cardIdsWithTags = await CardTag.findAll({
      where: { tagId: { [Op.in]: filters.tagIds } },
      attributes: ['cardId'],
      group: ['cardId'],
    }).then((results) => results.map((r) => r.cardId));

    cards = cards.filter((card) => cardIdsWithTags.includes(card.id));
  }

  const hasMore = cards.length > limit;
  if (hasMore) {
    cards = cards.slice(0, limit);
  }

  const nextCursor = hasMore ? cards[cards.length - 1].id : null;

  if (!cursor && Object.keys(filters).length === 0) {
    await cacheService.set(cacheKey, cards, CACHE_TTL.BOARD_CARDS);
  }

  return {
    cards,
    nextCursor,
    hasMore,
  };
};

const getCardComments = async (cardId, offset = 0, limit = 20) => {
  return Comment.findAll({
    where: { cardId, parentId: null },
    include: [
      {
        model: User,
        as: 'user',
        attributes: ['id', 'name', 'email', 'avatarUrl'],
      },
      {
        model: Comment,
        as: 'replies',
        include: [
          {
            model: User,
            as: 'user',
            attributes: ['id', 'name', 'email', 'avatarUrl'],
          },
        ],
      },
    ],
    order: [['createdAt', 'DESC']],
    offset,
    limit,
  });
};

const getCardAttachments = async (cardId) => {
  return Attachment.findAll({
    where: { cardId },
    order: [['createdAt', 'DESC']],
  });
};

module.exports = {
  createCard,
  getCardById,
  getCardWithDetails,
  updateCard,
  moveCard,
  deleteCard,
  getBoardCards,
  getCardComments,
  getCardAttachments,
  checkWIPLimit,
  invalidateBoardCache,
};
