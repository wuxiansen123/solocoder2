const path = require('path');
const fs = require('fs');
const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { UploadedFile, Form, Submission, TeamMember, User } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const config = require('../config');

const ensureUploadDir = (relativePath) => {
  const uploadDir = path.join(process.cwd(), config.uploadDir, relativePath);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  return uploadDir;
};

const saveUploadedFile = async (file, formId, submissionId, fieldId, uploaderId) => {
  const relativePath = path.join(formId, submissionId, fieldId);
  const uploadDir = ensureUploadDir(relativePath);

  const ext = path.extname(file.originalname).toLowerCase();
  const storedName = `${uuidv4()}${ext}`;
  const filePath = path.join(uploadDir, storedName);

  await fs.promises.writeFile(filePath, file.buffer);

  const stats = await fs.promises.stat(filePath);

  const uploadedFile = await UploadedFile.create({
    formId,
    submissionId,
    fieldId,
    uploaderId,
    originalName: file.originalname,
    storedName,
    filePath,
    fileSize: file.size || stats.size,
    mimeType: file.mimetype,
    fileExtension: ext.replace('.', ''),
    fileUrl: `/uploads/${formId}/${submissionId}/${fieldId}/${storedName}`,
  });

  return uploadedFile;
};

const saveMultipleFiles = async (files, formId, submissionId, fieldId, uploaderId) => {
  const savedFiles = [];

  for (const file of files) {
    const savedFile = await saveUploadedFile(
      file,
      formId,
      submissionId,
      fieldId,
      uploaderId
    );
    savedFiles.push(savedFile);
  }

  return savedFiles;
};

const getFormFiles = async (formId, userId, options = {}) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const canAccess = await checkFileAccess(userId, formId);
  if (!canAccess) {
    throw new AppError('Access denied', 403);
  }

  const {
    page = 1,
    limit = 50,
    startDate,
    endDate,
    fileType,
    search,
    fieldId,
  } = options;

  const offset = (page - 1) * limit;
  const whereClause = { formId };

  if (fieldId) {
    whereClause.fieldId = fieldId;
  }

  if (fileType) {
    whereClause.mimeType = {
      [Op.like]: `${fileType}%`,
    };
  }

  if (startDate) {
    whereClause.created_at = {
      ...whereClause.created_at,
      [Op.gte]: new Date(startDate),
    };
  }

  if (endDate) {
    whereClause.created_at = {
      ...whereClause.created_at,
      [Op.lte]: new Date(endDate),
    };
  }

  if (search) {
    whereClause.originalName = {
      [Op.iLike]: `%${search}%`,
    };
  }

  const { count, rows } = await UploadedFile.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: Submission,
        as: 'submission',
        attributes: ['id', 'created_at'],
      },
      {
        model: User,
        as: 'uploader',
        attributes: ['id', 'name', 'email'],
      },
    ],
    order: [['created_at', 'DESC']],
    offset,
    limit,
  });

  return {
    files: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

const getTeamFiles = async (teamId, userId, options = {}) => {
  const member = await TeamMember.findOne({
    where: { teamId, userId },
  });

  if (!member) {
    throw new AppError('Not a member of this team', 403);
  }

  const forms = await Form.findAll({
    where: { teamId },
    attributes: ['id'],
  });

  const formIds = forms.map((f) => f.id);

  if (formIds.length === 0) {
    return {
      files: [],
      pagination: { page: options.page || 1, limit: options.limit || 50, total: 0, totalPages: 0 },
    };
  }

  const {
    page = 1,
    limit = 50,
    formId,
    startDate,
    endDate,
    fileType,
    search,
  } = options;

  const offset = (page - 1) * limit;
  const whereClause = { formId: formId || formIds };

  if (fileType) {
    whereClause.mimeType = {
      [Op.like]: `${fileType}%`,
    };
  }

  if (startDate) {
    whereClause.created_at = {
      ...whereClause.created_at,
      [Op.gte]: new Date(startDate),
    };
  }

  if (endDate) {
    whereClause.created_at = {
      ...whereClause.created_at,
      [Op.lte]: new Date(endDate),
    };
  }

  if (search) {
    whereClause.originalName = {
      [Op.iLike]: `%${search}%`,
    };
  }

  const { count, rows } = await UploadedFile.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: Form,
        as: 'form',
        attributes: ['id', 'title'],
      },
      {
        model: Submission,
        as: 'submission',
        attributes: ['id', 'created_at'],
      },
      {
        model: User,
        as: 'uploader',
        attributes: ['id', 'name', 'email'],
      },
    ],
    order: [['created_at', 'DESC']],
    offset,
    limit,
  });

  return {
    files: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

const getFile = async (fileId, userId) => {
  const file = await UploadedFile.findByPk(fileId, {
    include: [
      {
        model: Form,
        as: 'form',
        attributes: ['id', 'teamId'],
      },
    ],
  });

  if (!file) {
    throw new AppError('File not found', 404);
  }

  const canAccess = await checkFileAccess(userId, file.formId);
  if (!canAccess) {
    throw new AppError('Access denied', 403);
  }

  return file;
};

const deleteFile = async (fileId, userId) => {
  const file = await getFile(fileId, userId);

  try {
    await fs.promises.unlink(file.filePath);
  } catch (error) {
    logger.warn(`Failed to delete file from disk: ${file.filePath}`);
  }

  await file.destroy();

  return { success: true };
};

const deleteFiles = async (fileIds, userId) => {
  const results = [];

  for (const fileId of fileIds) {
    try {
      await deleteFile(fileId, userId);
      results.push({ fileId, success: true });
    } catch (error) {
      results.push({ fileId, success: false, error: error.message });
    }
  }

  return {
    total: fileIds.length,
    successful: results.filter((r) => r.success).length,
    failed: results.filter((r) => !r.success).length,
    results,
  };
};

const checkFileAccess = async (userId, formId) => {
  const form = await Form.findByPk(formId);
  if (!form) return false;

  if (form.creatorId === userId) {
    return true;
  }

  const member = await TeamMember.findOne({
    where: {
      teamId: form.teamId,
      userId,
    },
  });

  if (!member) return false;

  return member.role === 'admin' || member.role === 'editor';
};

const getFileStats = async (formId, userId) => {
  const canAccess = await checkFileAccess(userId, formId);
  if (!canAccess) {
    throw new AppError('Access denied', 403);
  }

  const files = await UploadedFile.findAll({
    where: { formId },
    attributes: ['fileSize', 'mimeType', 'created_at'],
  });

  const totalFiles = files.length;
  const totalSize = files.reduce((sum, f) => sum + (f.fileSize || 0), 0);

  const typeStats = {};
  for (const file of files) {
    const type = file.mimeType?.split('/')[0] || 'unknown';
    typeStats[type] = (typeStats[type] || 0) + 1;
  }

  return {
    totalFiles,
    totalSize,
    totalSizeMB: (totalSize / (1024 * 1024)).toFixed(2),
    typeStats,
  };
};

module.exports = {
  saveUploadedFile,
  saveMultipleFiles,
  getFormFiles,
  getTeamFiles,
  getFile,
  deleteFile,
  deleteFiles,
  checkFileAccess,
  getFileStats,
  ensureUploadDir,
};
