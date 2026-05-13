const fs = require('fs');
const path = require('path');
const multer = require('multer');
const { Attachment, Card, Board } = require('../models');
const { AppError } = require('../middleware');
const config = require('../config');
const { getTeamRole } = require('./boardService');

const uploadDir = path.join(process.cwd(), config.uploadDir);

if (!fs.existsSync(uploadDir)) {
  fs.mkdirSync(uploadDir, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, uniqueSuffix + ext);
  },
});

const fileFilter = (req, file, cb) => {
  if (config.allowedFileTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new AppError('File type not allowed', 400), false);
  }
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: config.maxFileSize,
  },
});

const uploadAttachment = async (userId, cardId, file) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role || role === 'viewer') {
    throw new AppError('Insufficient permissions', 403);
  }

  const attachment = await Attachment.create({
    cardId,
    uploadedBy: userId,
    originalName: file.originalname,
    storedName: file.filename,
    filePath: file.path,
    fileSize: file.size,
    mimeType: file.mimetype,
    fileUrl: `/uploads/${file.filename}`,
  });

  return attachment;
};

const getAttachments = async (userId, cardId) => {
  const card = await Card.findByPk(cardId);
  if (!card) {
    throw new AppError('Card not found', 404);
  }

  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role) {
    throw new AppError('Access denied', 403);
  }

  return Attachment.findAll({
    where: { cardId },
    order: [['createdAt', 'DESC']],
  });
};

const deleteAttachment = async (userId, attachmentId) => {
  const attachment = await Attachment.findByPk(attachmentId);
  if (!attachment) {
    throw new AppError('Attachment not found', 404);
  }

  const card = await Card.findByPk(attachment.cardId);
  const board = await Board.findByPk(card.boardId);
  const role = await getTeamRole(userId, board.teamId);

  if (!role || (role === 'viewer' && attachment.uploadedBy !== userId)) {
    throw new AppError('Insufficient permissions', 403);
  }

  try {
    if (fs.existsSync(attachment.filePath)) {
      fs.unlinkSync(attachment.filePath);
    }
  } catch (err) {
    console.error('Failed to delete file:', err);
  }

  await attachment.destroy();
  return true;
};

module.exports = {
  upload,
  uploadAttachment,
  getAttachments,
  deleteAttachment,
};
