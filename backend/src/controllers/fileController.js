const fileService = require('../services/fileService');
const { successResponse, errorResponse } = require('../middleware');

const uploadAttachment = async (req, res, next) => {
  try {
    const { cardId } = req.params;

    if (!req.file) {
      return errorResponse(res, 'No file uploaded', 400);
    }

    const attachment = await fileService.uploadAttachment(
      req.user.id,
      cardId,
      req.file
    );

    return successResponse(res, attachment);
  } catch (err) {
    next(err);
  }
};

const getAttachments = async (req, res, next) => {
  try {
    const { cardId } = req.params;

    const attachments = await fileService.getAttachments(req.user.id, cardId);

    return successResponse(res, attachments);
  } catch (err) {
    next(err);
  }
};

const deleteAttachment = async (req, res, next) => {
  try {
    const { attachmentId } = req.params;

    await fileService.deleteAttachment(req.user.id, attachmentId);

    return successResponse(res, { message: 'Attachment deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  uploadAttachment,
  getAttachments,
  deleteAttachment,
};
