const submissionService = require('../services/submissionService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getPublishedForm = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const form = await submissionService.getPublishedForm(formId);
    successResponse(res, { form });
  } catch (error) {
    logger.error('Get published form error:', error);
    next(error);
  }
};

const createSubmission = async (req, res, next) => {
  try {
    const { formId } = req.params;
    let data = {};
    let files = {};

    if (req.is('multipart/form-data')) {
      if (req.body && typeof req.body.data === 'string') {
        try {
          data = JSON.parse(req.body.data);
        } catch (e) {
          data = {};
        }
      } else if (req.body && typeof req.body.data === 'object') {
        data = req.body.data;
      }

      if (req.files) {
        if (Array.isArray(req.files)) {
          for (const file of req.files) {
            const fieldId = file.fieldname;
            if (!files[fieldId]) {
              files[fieldId] = file;
            }
          }
        } else {
          for (const [fieldId, file] of Object.entries(req.files)) {
            if (Array.isArray(file)) {
              files[fieldId] = file[0];
            } else {
              files[fieldId] = file;
            }
          }
        }
      }
    } else {
      data = req.body;
    }

    const result = await submissionService.createSubmission(
      formId,
      data,
      Object.keys(files).length > 0 ? files : null,
      req
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Create submission error:', error);
    next(error);
  }
};

const getFormSubmissions = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const {
      page,
      limit,
      search,
      searchField,
      startDate,
      endDate,
    } = req.query;

    const result = await submissionService.getFormSubmissions(formId, req.user.id, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      search,
      searchField,
      startDate,
      endDate,
    });
    successResponse(res, result);
  } catch (error) {
    logger.error('Get form submissions error:', error);
    next(error);
  }
};

const getSubmission = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const submission = await submissionService.getSubmission(submissionId, req.user.id);
    successResponse(res, { submission });
  } catch (error) {
    logger.error('Get submission error:', error);
    next(error);
  }
};

const deleteSubmission = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const result = await submissionService.deleteSubmission(submissionId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete submission error:', error);
    next(error);
  }
};

const deleteSubmissions = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { submissionIds } = req.body;
    const result = await submissionService.deleteSubmissions(formId, submissionIds, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete submissions error:', error);
    next(error);
  }
};

module.exports = {
  getPublishedForm,
  createSubmission,
  getFormSubmissions,
  getSubmission,
  deleteSubmission,
  deleteSubmissions,
};
