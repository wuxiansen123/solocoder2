const formService = require('../services/formService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getTeamForms = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const forms = await formService.getTeamForms(teamId, req.user.id);
    successResponse(res, { forms });
  } catch (error) {
    logger.error('Get team forms error:', error);
    next(error);
  }
};

const getFormById = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const form = await formService.getFormById(formId, req.user.id);
    successResponse(res, { form });
  } catch (error) {
    logger.error('Get form error:', error);
    next(error);
  }
};

const createForm = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const form = await formService.createForm(teamId, req.user.id, req.body);
    successResponse(res, { form });
  } catch (error) {
    logger.error('Create form error:', error);
    next(error);
  }
};

const updateForm = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const form = await formService.updateForm(formId, req.user.id, req.body);
    successResponse(res, { form });
  } catch (error) {
    logger.error('Update form error:', error);
    next(error);
  }
};

const deleteForm = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const result = await formService.deleteForm(formId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete form error:', error);
    next(error);
  }
};

const publishForm = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const result = await formService.publishForm(formId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Publish form error:', error);
    next(error);
  }
};

const closeForm = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const form = await formService.closeForm(formId, req.user.id);
    successResponse(res, { form });
  } catch (error) {
    logger.error('Close form error:', error);
    next(error);
  }
};

const startEditingPublishedForm = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const result = await formService.startEditingPublishedForm(formId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Start editing form error:', error);
    next(error);
  }
};

const getFormVersions = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const versions = await formService.getFormVersions(formId, req.user.id);
    successResponse(res, { versions });
  } catch (error) {
    logger.error('Get form versions error:', error);
    next(error);
  }
};

const updateThemeConfig = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const form = await formService.updateThemeConfig(formId, req.user.id, req.body);
    successResponse(res, { form });
  } catch (error) {
    logger.error('Update theme config error:', error);
    next(error);
  }
};

module.exports = {
  getTeamForms,
  getFormById,
  createForm,
  updateForm,
  deleteForm,
  publishForm,
  closeForm,
  startEditingPublishedForm,
  getFormVersions,
  updateThemeConfig,
};
