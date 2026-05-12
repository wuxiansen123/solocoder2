const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const AWS = require('aws-sdk');
const { v4: uuidv4 } = require('uuid');
const { File } = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');
const config = require('../config');

class LocalStorage {
  constructor() {
    this.basePath = path.resolve(config.storage.localPath);
    this.ensureDirectoryExists(this.basePath);
  }

  ensureDirectoryExists(dirPath) {
    if (!fs.existsSync(dirPath)) {
      fs.mkdirSync(dirPath, { recursive: true });
    }
  }

  async upload(file, filename) {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const relativeDir = path.join(year.toString(), month);
    const fullDir = path.join(this.basePath, relativeDir);
    
    this.ensureDirectoryExists(fullDir);
    
    const storedName = `${uuidv4()}-${filename}`;
    const fullPath = path.join(fullDir, storedName);
    const relativePath = path.join(relativeDir, storedName);

    await fs.promises.writeFile(fullPath, file.buffer);

    return {
      storedName,
      filePath: relativePath,
      fileUrl: null
    };
  }

  async getFile(filePath) {
    const fullPath = path.join(this.basePath, filePath);
    if (!fs.existsSync(fullPath)) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }
    return fs.promises.readFile(fullPath);
  }

  async delete(filePath) {
    const fullPath = path.join(this.basePath, filePath);
    if (fs.existsSync(fullPath)) {
      await fs.promises.unlink(fullPath);
    }
    return true;
  }

  getFileStream(filePath) {
    const fullPath = path.join(this.basePath, filePath);
    if (!fs.existsSync(fullPath)) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }
    return fs.createReadStream(fullPath);
  }
}

class S3Storage {
  constructor() {
    this.s3 = new AWS.S3({
      accessKeyId: config.storage.s3.accessKeyId,
      secretAccessKey: config.storage.s3.secretAccessKey,
      region: config.storage.s3.region
    });
    this.bucket = config.storage.s3.bucket;
  }

  async upload(file, filename) {
    const year = new Date().getFullYear();
    const month = String(new Date().getMonth() + 1).padStart(2, '0');
    const storedName = `${uuidv4()}-${filename}`;
    const key = `uploads/${year}/${month}/${storedName}`;

    const result = await this.s3.upload({
      Bucket: this.bucket,
      Key: key,
      Body: file.buffer,
      ContentType: file.mimetype
    }).promise();

    return {
      storedName,
      filePath: key,
      fileUrl: result.Location
    };
  }

  async getFile(filePath) {
    const result = await this.s3.getObject({
      Bucket: this.bucket,
      Key: filePath
    }).promise();
    return result.Body;
  }

  async delete(filePath) {
    await this.s3.deleteObject({
      Bucket: this.bucket,
      Key: filePath
    }).promise();
    return true;
  }

  async getSignedUrl(filePath, expiresIn = 3600) {
    return this.s3.getSignedUrl('getObject', {
      Bucket: this.bucket,
      Key: filePath,
      Expires: expiresIn
    });
  }
}

const fileService = {
  storage: null,

  init() {
    if (!this.storage) {
      this.storage = config.storage.type === 's3' 
        ? new S3Storage() 
        : new LocalStorage();
    }
    return this.storage;
  },

  getStorage() {
    return this.init();
  },

  calculateFileHash(buffer) {
    return crypto.createHash('sha256').update(buffer).digest('hex');
  },

  validateFile(file) {
    if (file.size > config.upload.maxFileSize) {
      throw new AppError('文件大小超过限制', 400, 'FILE_TOO_LARGE');
    }

    const ext = path.extname(file.originalname).toLowerCase().replace('.', '');
    if (!config.upload.allowedFileTypes.includes(ext)) {
      throw new AppError('不支持的文件类型', 400, 'INVALID_FILE_TYPE');
    }

    return true;
  },

  async uploadFile(file, userId, organizationId, metaData = {}) {
    const storage = this.init();
    this.validateFile(file);

    const fileHash = this.calculateFileHash(file.buffer);

    const uploadResult = await storage.upload(file, file.originalname);

    const fileRecord = await File.create({
      organization_id: organizationId,
      uploaded_by: userId,
      project_id: metaData.project_id || null,
      task_id: metaData.task_id || null,
      parent_type: metaData.parent_type || null,
      parent_id: metaData.parent_id || null,
      original_name: file.originalname,
      stored_name: uploadResult.storedName,
      file_path: uploadResult.filePath,
      file_url: uploadResult.fileUrl,
      file_size: file.size,
      mime_type: file.mimetype,
      storage_type: config.storage.type,
      file_hash: fileHash,
      tags: metaData.tags || [],
      is_public: metaData.is_public || false
    });

    logger.info(`文件上传成功: ${file.originalname}, ID: ${fileRecord.id}`);
    return this.formatFile(fileRecord);
  },

  async uploadFiles(files, userId, organizationId, metaData = {}) {
    const results = [];
    for (const file of files) {
      try {
        const result = await this.uploadFile(file, userId, organizationId, metaData);
        results.push(result);
      } catch (error) {
        results.push({
          success: false,
          error: error.message,
          fileName: file.originalname
        });
      }
    }
    return results;
  },

  async getFileById(fileId, userId, organizationId) {
    const file = await File.findOne({
      where: { id: fileId, organization_id: organizationId, deleted_at: null }
    });

    if (!file) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }

    return this.formatFile(file);
  },

  async getFileContent(fileId, userId, organizationId) {
    const file = await File.findOne({
      where: { id: fileId, organization_id: organizationId, deleted_at: null }
    });

    if (!file) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }

    const storage = this.init();
    const content = await storage.getFile(file.file_path);

    await file.increment('download_count');

    return {
      content,
      mimeType: file.mime_type,
      fileName: file.original_name,
      fileSize: file.file_size
    };
  },

  async getFileStream(fileId, userId, organizationId) {
    const file = await File.findOne({
      where: { id: fileId, organization_id: organizationId, deleted_at: null }
    });

    if (!file) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }

    const storage = this.init();
    
    if (config.storage.type === 'local') {
      const stream = storage.getFileStream(file.file_path);
      await file.increment('download_count');
      return {
        stream,
        mimeType: file.mime_type,
        fileName: file.original_name,
        fileSize: file.file_size
      };
    } else {
      const url = await storage.getSignedUrl(file.file_path);
      await file.increment('download_count');
      return {
        redirectUrl: url,
        mimeType: file.mime_type,
        fileName: file.original_name
      };
    }
  },

  async getFilesByProject(projectId, userId, organizationId, options = {}) {
    const { page = 1, limit = 50 } = options;
    
    const offset = (page - 1) * limit;
    
    const { count, rows } = await File.findAndCountAll({
      where: { 
        project_id: projectId, 
        organization_id: organizationId,
        deleted_at: null 
      },
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      files: rows.map(f => this.formatFile(f)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async getFilesByTask(taskId, userId, organizationId, options = {}) {
    const { page = 1, limit = 50 } = options;
    
    const offset = (page - 1) * limit;
    
    const { count, rows } = await File.findAndCountAll({
      where: { 
        task_id: taskId, 
        organization_id: organizationId,
        deleted_at: null 
      },
      limit,
      offset,
      order: [['created_at', 'DESC']]
    });

    return {
      files: rows.map(f => this.formatFile(f)),
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit)
      }
    };
  },

  async deleteFile(fileId, userId, organizationId) {
    const file = await File.findOne({
      where: { id: fileId, organization_id: organizationId, deleted_at: null }
    });

    if (!file) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }

    if (file.uploaded_by !== userId) {
      throw new AppError('无权删除此文件', 403, 'FORBIDDEN');
    }

    const storage = this.init();
    try {
      await storage.delete(file.file_path);
    } catch (error) {
      logger.warn('删除物理文件失败:', error.message);
    }

    await file.update({ deleted_at: new Date() });

    logger.info(`文件已删除: ${fileId}`);
    return { success: true };
  },

  async updateFile(fileId, userId, organizationId, updateData) {
    const file = await File.findOne({
      where: { id: fileId, organization_id: organizationId, deleted_at: null }
    });

    if (!file) {
      throw new AppError('文件不存在', 404, 'FILE_NOT_FOUND');
    }

    if (file.uploaded_by !== userId) {
      throw new AppError('无权修改此文件', 403, 'FORBIDDEN');
    }

    const allowedFields = ['tags', 'is_public'];
    const filteredData = {};
    allowedFields.forEach(field => {
      if (updateData[field] !== undefined) {
        filteredData[field] = updateData[field];
      }
    });

    await file.update(filteredData);

    logger.info(`文件更新成功: ${fileId}`);
    return this.formatFile(file);
  },

  formatFile(file) {
    const json = file.toJSON ? file.toJSON() : file;
    return {
      id: json.id,
      originalName: json.original_name,
      storedName: json.stored_name,
      filePath: json.file_path,
      fileUrl: json.file_url,
      fileSize: json.file_size,
      mimeType: json.mime_type,
      storageType: json.storage_type,
      fileHash: json.file_hash,
      tags: json.tags,
      isPublic: json.is_public,
      downloadCount: json.download_count,
      projectId: json.project_id,
      taskId: json.task_id,
      parentType: json.parent_type,
      parentId: json.parent_id,
      uploadedBy: json.uploaded_by,
      createdAt: json.created_at,
      updatedAt: json.updated_at
    };
  }
};

module.exports = fileService;
