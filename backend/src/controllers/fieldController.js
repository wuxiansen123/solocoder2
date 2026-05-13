const fieldService = require('../services/fieldService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getFormFields = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { version } = req.query;
    const fields = await fieldService.getFormFields(
      formId,
      req.user.id,
      version ? parseInt(version) : undefined
    );
    successResponse(res, { fields });
  } catch (error) {
    logger.error('Get form fields error:', error);
    next(error);
  }
};

const createField = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const field = await fieldService.createField(formId, req.user.id, req.body);
    successResponse(res, { field });
  } catch (error) {
    logger.error('Create field error:', error);
    next(error);
  }
};

const updateField = async (req, res, next) => {
  try {
    const { formId, fieldId } = req.params;
    const field = await fieldService.updateField(formId, fieldId, req.user.id, req.body);
    successResponse(res, { field });
  } catch (error) {
    logger.error('Update field error:', error);
    next(error);
  }
};

const deleteField = async (req, res, next) => {
  try {
    const { formId, fieldId } = req.params;
    const result = await fieldService.deleteField(formId, fieldId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete field error:', error);
    next(error);
  }
};

const reorderFields = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { order } = req.body;
    const fields = await fieldService.reorderFields(formId, req.user.id, order);
    successResponse(res, { fields });
  } catch (error) {
    logger.error('Reorder fields error:', error);
    next(error);
  }
};

const copyField = async (req, res, next) => {
  try {
    const { formId, fieldId } = req.params;
    const field = await fieldService.copyField(formId, fieldId, req.user.id);
    successResponse(res, { field });
  } catch (error) {
    logger.error('Copy field error:', error);
    next(error);
  }
};

const moveField = async (req, res, next) => {
  try {
    const { formId, fieldId } = req.params;
    const { position } = req.body;
    const fields = await fieldService.moveField(formId, fieldId, req.user.id, position);
    successResponse(res, { fields });
  } catch (error) {
    logger.error('Move field error:', error);
    next(error);
  }
};

const batchUpdateFields = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { updates } = req.body;
    const fields = await fieldService.batchUpdateFields(formId, req.user.id, updates);
    successResponse(res, { fields });
  } catch (error) {
    logger.error('Batch update fields error:', error);
    next(error);
  }
};

const getFieldTypes = async (req, res, next) => {
  try {
    successResponse(res, { types: fieldService.FIELD_TYPES });
  } catch (error) {
    logger.error('Get field types error:', error);
    next(error);
  }
};

module.exports = {
  getFormFields,
  createField,
  updateField,
  deleteField,
  reorderFields,
  copyField,
  moveField,
  batchUpdateFields,
  getFieldTypes,
};
