const path = require('path');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const { Form, FormField, Submission, UploadedFile, User } = require('../models');
const cacheService = require('./cacheService');
const formService = require('./formService');
const { AppError } = require('../middleware/errorHandler');
const config = require('../config');
const logger = require('../utils/logger');

const getPublishedForm = async (formId) => {
  let formData = await cacheService.getPublishedForm(formId);

  if (!formData) {
    formData = await cacheService.cachePublishedForm(formId);
  }

  if (!formData) {
    throw new AppError('Form not found or not published', 404);
  }

  return formData;
};

const validateFieldValue = (field, value) => {
  const { type, config } = field;
  const errors = [];

  if (type === 'file') {
    return errors;
  }

  if (config.required && (value === undefined || value === null || value === '')) {
    errors.push(`${config.label} is required`);
    return errors;
  }

  if (value === undefined || value === null || value === '') {
    return errors;
  }

  switch (type) {
    case 'text':
    case 'textarea':
      if (typeof value !== 'string') {
        errors.push(`${config.label} must be a string`);
      } else {
        if (config.minLength && value.length < config.minLength) {
          errors.push(`${config.label} must be at least ${config.minLength} characters`);
        }
        if (config.maxLength && value.length > config.maxLength) {
          errors.push(`${config.label} must be at most ${config.maxLength} characters`);
        }
        if (config.pattern && !new RegExp(config.pattern).test(value)) {
          errors.push(config.patternMessage || `${config.label} format is invalid`);
        }
      }
      break;

    case 'email':
      if (typeof value !== 'string') {
        errors.push(`${config.label} must be a string`);
      } else {
        const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailRegex.test(value)) {
          errors.push(`${config.label} must be a valid email address`);
        }
      }
      break;

    case 'number':
      const numValue = Number(value);
      if (isNaN(numValue)) {
        errors.push(`${config.label} must be a valid number`);
      } else {
        if (config.min !== undefined && config.min !== null && numValue < config.min) {
          errors.push(`${config.label} must be at least ${config.min}`);
        }
        if (config.max !== undefined && config.max !== null && numValue > config.max) {
          errors.push(`${config.label} must be at most ${config.max}`);
        }
      }
      break;

    case 'date':
      const dateValue = new Date(value);
      if (isNaN(dateValue.getTime())) {
        errors.push(`${config.label} must be a valid date`);
      } else {
        if (config.minDate) {
          const minDate = new Date(config.minDate);
          if (dateValue < minDate) {
            errors.push(`${config.label} must be on or after ${config.minDate}`);
          }
        }
        if (config.maxDate) {
          const maxDate = new Date(config.maxDate);
          if (dateValue > maxDate) {
            errors.push(`${config.label} must be on or before ${config.maxDate}`);
          }
        }
      }
      break;

    case 'radio':
    case 'select':
      if (config.options && config.options.length > 0) {
        const validValues = config.options.map((o) => o.value);
        if (!validValues.includes(value)) {
          errors.push(`${config.label} has an invalid option`);
        }
      }
      break;

    case 'checkbox':
      if (!Array.isArray(value)) {
        errors.push(`${config.label} must be an array`);
      } else if (config.options && config.options.length > 0) {
        const validValues = config.options.map((o) => o.value);
        const invalidValues = value.filter((v) => !validValues.includes(v));
        if (invalidValues.length > 0) {
          errors.push(`${config.label} has invalid options`);
        }
      }
      break;

    case 'file':
      if (value && typeof value !== 'object') {
        errors.push(`${config.label} must be a file object`);
      }
      break;

    default:
      break;
  }

  return errors;
};

const validateSubmission = (fields, data) => {
  const errors = {};

  for (const field of fields) {
    const value = data[field.id];
    const fieldErrors = validateFieldValue(field, value);

    if (fieldErrors.length > 0) {
      errors[field.id] = fieldErrors;
    }
  }

  return Object.keys(errors).length > 0 ? errors : null;
};

const ensureUploadDir = () => {
  const uploadDir = path.join(process.cwd(), config.uploadDir);
  if (!fs.existsSync(uploadDir)) {
    fs.mkdirSync(uploadDir, { recursive: true });
  }
  return uploadDir;
};

const saveUploadedFile = async (file, fieldId) => {
  const uploadDir = ensureUploadDir();
  const ext = path.extname(file.originalname).toLowerCase();
  const storedName = `${uuidv4()}${ext}`;
  const filePath = path.join(uploadDir, storedName);

  await fs.promises.writeFile(filePath, file.buffer);

  return {
    originalName: file.originalname,
    storedName,
    filePath,
    fileSize: file.size,
    mimeType: file.mimetype,
    fileUrl: `/uploads/${storedName}`,
  };
};

const createSubmission = async (formId, data, files, req) => {
  const formData = await getPublishedForm(formId);
  const form = await Form.findByPk(formId);

  if (!form) {
    throw new AppError('Form not found', 404);
  }

  if (form.status !== 'published') {
    throw new AppError('Form is not published', 400);
  }

  if (form.submissionsLimit && form.submissionsCount >= form.submissionsLimit) {
    throw new AppError('Form submission limit reached', 400);
  }

  const validationErrors = validateSubmission(formData.fields, data);
  if (validationErrors) {
    const err = new AppError('Validation failed', 400);
    err.details = validationErrors;
    throw err;
  }

  const fileValidationErrors = {};
  const MAX_FILE_SIZE = 10 * 1024 * 1024;
  const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'application/pdf'];

  for (const field of formData.fields) {
    if (field.type === 'file') {
      const uploadedFile = files?.[field.id];

      if (field.config.required && !uploadedFile) {
        fileValidationErrors[field.id] = [`${field.config.label} is required`];
      }

      if (uploadedFile) {
        if (uploadedFile.size > MAX_FILE_SIZE) {
          fileValidationErrors[field.id] = [`${field.config.label} must be less than 10MB`];
        }
        if (!ALLOWED_MIME_TYPES.includes(uploadedFile.mimetype)) {
          const existingErrors = fileValidationErrors[field.id] || [];
          existingErrors.push(`${field.config.label} must be JPG, PNG, or PDF`);
          fileValidationErrors[field.id] = existingErrors;
        }
      }
    }
  }

  if (Object.keys(fileValidationErrors).length > 0) {
    const err = new AppError('Validation failed', 400);
    err.details = fileValidationErrors;
    throw err;
  }

  const processedData = {};
  const fileRecords = [];

  for (const field of formData.fields) {
    const value = data[field.id];

    if (value !== undefined && value !== null && value !== '') {
      if (field.type === 'file') {
        const uploadedFile = files?.[field.id];
        if (uploadedFile) {
          const fileInfo = await saveUploadedFile(uploadedFile, field.id);
          fileRecords.push({
            fieldId: field.id,
            ...fileInfo,
          });
          processedData[field.id] = {
            fileName: fileInfo.originalName,
            fileUrl: fileInfo.fileUrl,
            fileSize: fileInfo.fileSize,
          };
        } else if (typeof value === 'object' && value.fileUrl) {
          processedData[field.id] = value;
        }
      } else {
        processedData[field.id] = value;
      }
    }
  }

  const submission = await Submission.create({
    formId,
    versionNumber: form.publishedVersion,
    submitterId: req.user?.id,
    submitterIp: req.ip,
    submitterUserAgent: req.headers['user-agent'],
    data: processedData,
  });

  for (const fileRecord of fileRecords) {
    await UploadedFile.create({
      submissionId: submission.id,
      ...fileRecord,
    });
  }

  await cacheService.invalidateFormCache(formId);

  return {
    submissionId: submission.id,
    thankYouMessage: formData.thankYouMessage,
    redirectUrl: formData.redirectUrl,
  };
};

const getSubmission = async (submissionId, userId) => {
  const submission = await Submission.findByPk(submissionId, {
    include: [
      {
        model: Form,
        as: 'form',
      },
      {
        model: UploadedFile,
        as: 'files',
      },
    ],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  const canView = await formService.canManageSubmissions(submission.formId, userId);
  if (!canView) {
    throw new AppError('Access denied', 403);
  }

  return {
    ...submission.toJSON(),
    files: submission.files?.map((f) => f.toJSON()) || [],
  };
};

const getFormSubmissions = async (formId, userId, options = {}) => {
  const canManage = await formService.canManageSubmissions(formId, userId);
  if (!canManage) {
    throw new AppError('Access denied', 403);
  }

  const {
    page = 1,
    limit = 20,
    search,
    searchField,
    startDate,
    endDate,
  } = options;

  const offset = (page - 1) * limit;
  const whereClause = { formId };

  if (startDate) {
    whereClause.created_at = {
      ...whereClause.created_at,
      [Submission.sequelize.Op.gte]: new Date(startDate),
    };
  }

  if (endDate) {
    whereClause.created_at = {
      ...whereClause.created_at,
      [Submission.sequelize.Op.lte]: new Date(endDate),
    };
  }

  const { count, rows } = await Submission.findAndCountAll({
    where: whereClause,
    include: [
      {
        model: User,
        as: 'submitter',
        attributes: ['id', 'name', 'email'],
      },
      {
        model: UploadedFile,
        as: 'files',
      },
    ],
    order: [['created_at', 'DESC']],
    offset,
    limit,
  });

  let submissions = rows.map((s) => ({
    ...s.toJSON(),
    files: s.files?.map((f) => f.toJSON()) || [],
  }));

  if (search && searchField) {
    submissions = submissions.filter((s) => {
      const value = s.data?.[searchField];
      if (typeof value === 'string') {
        return value.toLowerCase().includes(search.toLowerCase());
      }
      return false;
    });
  }

  return {
    submissions,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

const deleteSubmission = async (submissionId, userId) => {
  const submission = await Submission.findByPk(submissionId, {
    include: [{ model: Form, as: 'form' }],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  const canManage = await formService.canManageSubmissions(submission.formId, userId);
  if (!canManage) {
    throw new AppError('Access denied', 403);
  }

  await submission.destroy();

  return { message: 'Submission deleted successfully' };
};

const deleteSubmissions = async (formId, submissionIds, userId) => {
  const canManage = await formService.canManageSubmissions(formId, userId);
  if (!canManage) {
    throw new AppError('Access denied', 403);
  }

  await Submission.destroy({
    where: {
      formId,
      id: submissionIds,
    },
  });

  return { message: `${submissionIds.length} submissions deleted successfully` };
};

module.exports = {
  getPublishedForm,
  validateFieldValue,
  validateSubmission,
  createSubmission,
  getSubmission,
  getFormSubmissions,
  deleteSubmission,
  deleteSubmissions,
};
