const { Comment, Card, Board } = require('../models');
const { AppError } = require('../middleware');
const { getTeamRole } = require('./boardService');

const canComment = (role) => {
  return role === 'admin' || role === 'editor';
};

const createComment = async (userId, cardId, content, parentId = null) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role || !canComment(role)) {
    throw new AppError('Insufficient permissions', 403);
  }

  const comment = await Comment.create({
    cardId,
    userId,
    parentId,
    content,
  });

  return comment;
};

const getCardComments = async (userId, cardId) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role) {
    throw new AppError('Access denied', 403);
  }

  const comments = await Comment.findAll({
    where: { cardId, parentId: null },
    include: [
      {
        model: Comment,
        as: 'replies',
      },
    ],
    order: [['createdAt', 'ASC']],
  });

  return comments;
};

const updateComment = async (userId, commentId, content) => {
  const comment = await Comment.findByPk(commentId);
  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  if (comment.userId !== userId) {
    throw new AppError('Cannot update comment from other user', 403);
  }

  await comment.update({ content });
  return comment;
};

const deleteComment = async (userId, commentId) => {
  const comment = await Comment.findByPk(commentId);
  if (!comment) {
    throw new AppError('Comment not found', 404);
  }

  if (comment.userId !== userId) {
    throw new AppError('Cannot delete comment from other user', 403);
  }

  await comment.destroy();
  return true;
};

module.exports = {
  createComment,
  getCardComments,
  updateComment,
  deleteComment,
};
