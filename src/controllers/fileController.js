const Joi = require('joi');
const multer = require('multer');
const fileService = require('../services/fileService');
const { catchAsync, AppError } = require('../middleware/errorHandler');
const config = require('../config');

const storage = multer.memoryStorage();

const upload = multer({
  storage,
  limits: {
    fileSize: config.upload.maxFileSize
  },
  fileFilter: (req, file, cb) => {
    const ext = file.originalname.split('.').pop().toLowerCase();
    if (config.upload.allowedFileTypes.includes(ext)) {
      cb(null, true);
    } else {
      cb(new AppError('不支持的文件类型', 400, 'INVALID_FILE_TYPE'));
    }
  }
});

const fileController = {
  upload: upload,

  uploadFile: catchAsync(async (req, res) => {
    if (!req.file) {
      throw new AppError('请选择要上传的文件', 400, 'NO_FILE_SELECTED');
    }

    const metaData = {
      project_id: req.body.project_id,
      task_id: req.body.task_id,
      parent_type: req.body.parent_type,
      parent_id: req.body.parent_id,
      tags: req.body.tags ? JSON.parse(req.body.tags) : [],
      is_public: req.body.is_public === 'true'
    };

    const file = await fileService.uploadFile(req.file, req.user.id, req.user.organizationId, metaData);
    
    res.status(201).json({
      success: true,
      message: '文件上传成功',
      data: file
    });
  }),

  uploadFiles: catchAsync(async (req, res) => {
    if (!req.files || req.files.length === 0) {
      throw new AppError('请选择要上传的文件', 400, 'NO_FILE_SELECTED');
    }

    const metaData = {
      project_id: req.body.project_id,
      task_id: req.body.task_id,
      parent_type: req.body.parent_type,
      parent_id: req.body.parent_id,
      tags: req.body.tags ? JSON.parse(req.body.tags) : [],
      is_public: req.body.is_public === 'true'
    };

    const results = await fileService.uploadFiles(req.files, req.user.id, req.user.organizationId, metaData);
    
    res.status(200).json({
      success: true,
      message: `处理了 ${results.length} 个文件`,
      data: results
    });
  }),

  getFileById: catchAsync(async (req, res) => {
    const file = await fileService.getFileById(req.params.id, req.user.id, req.user.organizationId);
    
    res.status(200).json({
      success: true,
      data: file
    });
  }),

  downloadFile: catchAsync(async (req, res) => {
    const result = await fileService.getFileStream(req.params.id, req.user.id, req.user.organizationId);
    
    if (result.redirectUrl) {
      return res.redirect(result.redirectUrl);
    }

    res.setHeader('Content-Type', result.mimeType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(result.fileName)}"`);
    res.setHeader('Content-Length', result.fileSize);
    
    result.stream.pipe(res);
  }),

  getFilesByProject: catchAsync(async (req, res) => {
    const { page = 1, limit = 50 } = req.query;
    
    const result = await fileService.getFilesByProject(req.params.projectId, req.user.id, req.user.organizationId, {
      page: parseInt(page),
      limit: parseInt(limit)
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  getFilesByTask: catchAsync(async (req, res) => {
    const { page = 1, limit = 50 } = req.query;
    
    const result = await fileService.getFilesByTask(req.params.taskId, req.user.id, req.user.organizationId, {
      page: parseInt(page),
      limit: parseInt(limit)
    });
    
    res.status(200).json({
      success: true,
      data: result
    });
  }),

  deleteFile: catchAsync(async (req, res) => {
    const result = await fileService.deleteFile(req.params.id, req.user.id, req.user.organizationId);
    
    res.status(200).json({
      success: true,
      message: '文件已删除',
      data: result
    });
  }),

  updateFile: catchAsync(async (req, res) => {
    const { tags, is_public } = req.body;
    
    const file = await fileService.updateFile(req.params.id, req.user.id, req.user.organizationId, {
      tags,
      is_public
    });
    
    res.status(200).json({
      success: true,
      message: '文件信息更新成功',
      data: file
    });
  })
};

module.exports = fileController;
