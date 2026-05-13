const commentService = require('../services/commentService');
const { successResponse, errorResponse } = require('../middleware');

const createComment = async (req, res, next) => {
  try {
    const { cardId } = req.params;
    const { content, parentId } = req.body;

    if (!content || !content.trim()) {
      return errorResponse(res, 'Comment content is required', 400);
    }

    const comment = await commentService.createComment(
      req.user.id,
      cardId,
      content,
      parentId
    );

    return successResponse(res, comment);
  } catch (err) {
    next(err);
  }
};

const getCardComments = async (req, res, next) => {
  try {
    const { cardId } = req.params;

    const comments = await commentService.getCardComments(req.user.id, cardId);

    return successResponse(res, comments);
  } catch (err) {
    next(err);
  }
};

const updateComment = async (req, res, next) => {
  try {
    const { commentId } = req.params;
    const { content } = req.body;

    if (!content || !content.trim()) {
      return errorResponse(res, 'Comment content is required', 400);
    }

    const comment = await commentService.updateComment(req.user.id, commentId, content);

    return successResponse(res, comment);
  } catch (err) {
    next(err);
  }
};

const deleteComment = async (req, res, next) => {
  try {
    const { commentId } = req.params;

    await commentService.deleteComment(req.user.id, commentId);

    return successResponse(res, { message: 'Comment deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  createComment,
  getCardComments,
  updateComment,
  deleteComment,
};
