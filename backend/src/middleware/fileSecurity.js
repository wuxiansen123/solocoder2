const fs = require('fs');
const path = require('path');
const redisClient = require('../config/redis');
const logger = require('../utils/logger');

const ALLOWED_EXTENSIONS = ['.jpg', '.jpeg', '.png', '.gif', '.pdf', '.docx'];
const ALLOWED_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/gif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
];

const MAGIC_NUMBERS = {
  jpeg: [0xFF, 0xD8, 0xFF],
  png: [0x89, 0x50, 0x4E, 0x47],
  gif: [0x47, 0x49, 0x46],
  pdf: [0x25, 0x50, 0x44, 0x46],
  docx: [0x50, 0x4B, 0x03, 0x04],
};

const MAX_FILE_SIZE = 10 * 1024 * 1024;
const DAILY_UPLOAD_LIMIT = 100 * 1024 * 1024;

function getDailyKey(userId) {
  const today = new Date().toISOString().split('T')[0];
  return `upload:daily:${userId}:${today}`;
}

async function checkDailyLimit(userId, fileSize) {
  const key = getDailyKey(userId);
  const currentUsage = await redisClient.get(key);
  const currentBytes = currentUsage ? parseInt(currentUsage, 10) : 0;

  if (currentBytes + fileSize > DAILY_UPLOAD_LIMIT) {
    throw new Error('今日上传容量已达上限（100MB），请明天再试');
  }

  await redisClient.set(key, currentBytes + fileSize, 'EX', 24 * 60 * 60);
  return true;
}

function checkFileExtension(filename) {
  const ext = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.includes(ext)) {
    throw new Error(`不支持的文件类型: ${ext}。允许的类型: ${ALLOWED_EXTENSIONS.join(', ')}`);
  }
  return true;
}

function checkMimeType(mimeType) {
  if (!ALLOWED_MIME_TYPES.includes(mimeType)) {
    throw new Error(`不支持的MIME类型: ${mimeType}`);
  }
  return true;
}

function checkMagicNumber(buffer, mimeType) {
  let expectedMagic;

  switch (mimeType) {
    case 'image/jpeg':
      expectedMagic = MAGIC_NUMBERS.jpeg;
      break;
    case 'image/png':
      expectedMagic = MAGIC_NUMBERS.png;
      break;
    case 'image/gif':
      expectedMagic = MAGIC_NUMBERS.gif;
      break;
    case 'application/pdf':
      expectedMagic = MAGIC_NUMBERS.pdf;
      break;
    case 'application/vnd.openxmlformats-officedocument.wordprocessingml.document':
      expectedMagic = MAGIC_NUMBERS.docx;
      break;
    default:
      throw new Error(`未知的文件类型: ${mimeType}`);
  }

  if (buffer.length < expectedMagic.length) {
    throw new Error('文件内容不完整或已损坏');
  }

  for (let i = 0; i < expectedMagic.length; i++) {
    if (buffer[i] !== expectedMagic[i]) {
      throw new Error('文件内容与扩展名不匹配，可能是恶意文件');
    }
  }

  return true;
}

async function validateFile(file, userId) {
  if (!file) {
    throw new Error('未找到上传的文件');
  }

  if (file.size > MAX_FILE_SIZE) {
    throw new Error(`文件大小超过限制（最大10MB，当前: ${(file.size / 1024 / 1024).toFixed(2)}MB）`);
  }

  checkFileExtension(file.originalname);
  checkMimeType(file.mimetype);

  const fileBuffer = fs.readFileSync(file.path || file.buffer);
  checkMagicNumber(fileBuffer, file.mimetype);

  await checkDailyLimit(userId, file.size);

  return true;
}

function fileUploadValidator(req, res, next) {
  const file = req.file;
  const userId = req.user?.id;

  if (!userId) {
    return res.status(401).json({
      success: false,
      error: '需要登录才能上传文件',
    });
  }

  validateFile(file, userId)
    .then(() => next())
    .catch((err) => {
      logger.warn(`File validation failed: ${err.message}`, {
        userId,
        file: file?.originalname,
        ip: req.ip,
      });

      if (req.file?.path) {
        fs.unlink(req.file.path, (unlinkErr) => {
          if (unlinkErr) {
            logger.error('Failed to delete invalid file:', unlinkErr);
          }
        });
      }

      res.status(400).json({
        success: false,
        error: err.message,
      });
    });
}

module.exports = {
  fileUploadValidator,
  validateFile,
  checkFileExtension,
  checkMimeType,
  checkMagicNumber,
  MAX_FILE_SIZE,
  DAILY_UPLOAD_LIMIT,
  ALLOWED_EXTENSIONS,
  ALLOWED_MIME_TYPES,
};
