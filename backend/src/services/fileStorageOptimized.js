const path = require('path');
const fs = require('fs');
const multer = require('multer');
const logger = require('../utils/logger');

const getDateBasedPath = (formId) => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  
  return path.join('uploads', formId, String(year), month, day);
};

const getFileStoragePath = (
  formId,
  submissionId = null,
  fieldId = null
) => {
  const datePath = getDateBasedPath(formId);
  
  if (submissionId && fieldId) {
    return path.join(datePath, submissionId, fieldId);
  }
  
  return datePath;
};

const generateUniqueFilename = (originalName) => {
  const timestamp = Date.now();
  const random = Math.random().toString(36).substring(2, 8);
  const ext = path.extname(originalName);
  const baseName = path.basename(originalName, ext);
  const safeBaseName = baseName.replace(/[^a-zA-Z0-9_\-]/g, '_');
  
  return `${timestamp}_${random}_${safeBaseName}${ext}`;
};

const ensureDirectoryExists = (dirPath) => {
  if (!fs.existsSync(dirPath)) {
    fs.mkdirSync(dirPath, { recursive: true });
    logger.info(`Created directory: ${dirPath}`);
  }
};

const createDateBasedStorage = () => {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const formId = req.params.formId || req.body.formId || 'unknown';
        const uploadPath = getDateBasedPath(formId);
        
        ensureDirectoryExists(uploadPath);
        cb(null, uploadPath);
      } catch (error) {
        logger.error('Error in multer destination:', error);
        cb(error, 'uploads');
      }
    },
    filename: (req, file, cb) => {
      const uniqueName = generateUniqueFilename(file.originalname);
      cb(null, uniqueName);
    },
  });
};

const createSubmissionStorage = () => {
  return multer.diskStorage({
    destination: (req, file, cb) => {
      try {
        const formId = req.params.formId || req.body.formId || 'unknown';
        const submissionId = req.params.submissionId || req.body.submissionId;
        const fieldId = file.fieldname;
        
        const uploadPath = getFileStoragePath(formId, submissionId, fieldId);
        
        ensureDirectoryExists(uploadPath);
        cb(null, uploadPath);
      } catch (error) {
        logger.error('Error in multer submission storage:', error);
        cb(error, 'uploads');
      }
    },
    filename: (req, file, cb) => {
      const uniqueName = generateUniqueFilename(file.originalname);
      cb(null, uniqueName);
    },
  });
};

const upload = multer({
  storage: createDateBasedStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
      'application/msword',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'application/vnd.ms-excel',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件类型: ${file.mimetype}`), false);
    }
  },
});

const multiFileUpload = multer({
  storage: createDateBasedStorage(),
  limits: {
    fileSize: 10 * 1024 * 1024,
    files: 10,
  },
  fileFilter: (req, file, cb) => {
    const allowedTypes = [
      'image/jpeg',
      'image/png',
      'image/gif',
      'image/webp',
      'application/pdf',
    ];
    
    if (allowedTypes.includes(file.mimetype)) {
      cb(null, true);
    } else {
      cb(new Error(`不支持的文件类型: ${file.mimetype}`), false);
    }
  },
});

const getFilesByDateRange = async (
  formId,
  startDate,
  endDate,
  options = {}
) => {
  const { fileType, search, limit = 50, cursor } = options;
  
  const results = [];
  const cursorDate = cursor ? new Date(cursor) : new Date();
  const start = new Date(startDate);
  const end = new Date(endDate);
  
  let currentDate = cursorDate;
  
  while (currentDate >= start && results.length < limit) {
    const year = currentDate.getFullYear();
    const month = String(currentDate.getMonth() + 1).padStart(2, '0');
    const day = String(currentDate.getDate()).padStart(2, '0');
    
    const dayPath = path.join('uploads', formId, String(year), month, day);
    
    if (fs.existsSync(dayPath)) {
      const files = scanDirectory(dayPath, { fileType, search });
      results.push(...files);
    }
    
    currentDate.setDate(currentDate.getDate() - 1);
  }
  
  const hasMore = currentDate >= start;
  const lastEvaluatedKey = hasMore
    ? currentDate.toISOString()
    : null;
  
  return {
    files: results.slice(0, limit),
    hasMore,
    lastEvaluatedKey,
  };
};

const scanDirectory = (dirPath, options = {}) => {
  const { fileType, search } = options;
  const results = [];
  
  if (!fs.existsSync(dirPath)) {
    return results;
  }
  
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  
  for (const entry of entries) {
    const fullPath = path.join(dirPath, entry.name);
    
    if (entry.isDirectory()) {
      results.push(...scanDirectory(fullPath, options));
    } else {
      const stats = fs.statSync(fullPath);
      
      if (search && !entry.name.includes(search)) {
        continue;
      }
      
      results.push({
        name: entry.name,
        path: fullPath,
        size: stats.size,
        createdAt: stats.birthtime,
        modifiedAt: stats.mtime,
      });
    }
  }
  
  return results;
};

const cleanOldFiles = async (formId, daysOld = 90) => {
  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - daysOld);
  
  let deletedCount = 0;
  let deletedSize = 0;
  
  const formDir = path.join('uploads', formId);
  
  if (!fs.existsSync(formDir)) {
    return { deletedCount: 0, deletedSize: 0 };
  }
  
  const processDirectory = (dirPath) => {
    if (!fs.existsSync(dirPath)) return;
    
    const entries = fs.readdirSync(dirPath, { withFileTypes: true });
    
    for (const entry of entries) {
      const fullPath = path.join(dirPath, entry.name);
      
      if (entry.isDirectory()) {
        processDirectory(fullPath);
        
        try {
          const remaining = fs.readdirSync(fullPath);
          if (remaining.length === 0) {
            fs.rmdirSync(fullPath);
          }
        } catch (error) {
          logger.warn(`Failed to remove empty directory: ${fullPath}`);
        }
      } else {
        const stats = fs.statSync(fullPath);
        
        if (stats.mtime < cutoffDate) {
          try {
            fs.unlinkSync(fullPath);
            deletedCount++;
            deletedSize += stats.size;
            logger.debug(`Deleted old file: ${fullPath}`);
          } catch (error) {
            logger.error(`Failed to delete old file: ${fullPath}`, error);
          }
        }
      }
    }
  };
  
  processDirectory(formDir);
  
  logger.info(`Cleaned ${deletedCount} old files (${deletedSize} bytes) for form ${formId}`);
  
  return { deletedCount, deletedSize };
};

module.exports = {
  getDateBasedPath,
  getFileStoragePath,
  generateUniqueFilename,
  ensureDirectoryExists,
  createDateBasedStorage,
  createSubmissionStorage,
  upload,
  multiFileUpload,
  getFilesByDateRange,
  scanDirectory,
  cleanOldFiles,
};
