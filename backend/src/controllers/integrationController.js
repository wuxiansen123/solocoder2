const webhookService = require('../services/webhookService');
const scheduledExportService = require('../services/scheduledExportService');
const apiTokenService = require('../services/apiTokenService');
const importService = require('../services/importService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getWebhookLogs = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { page, limit, status, eventType } = req.query;

    const result = await webhookService.getWebhookLogs(formId, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
      status,
      eventType,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get webhook logs error:', error);
    next(error);
  }
};

const createScheduledExport = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const result = await scheduledExportService.createScheduledExport(
      formId,
      req.user.id,
      req.body
    );
    successResponse(res, { export: result });
  } catch (error) {
    logger.error('Create scheduled export error:', error);
    next(error);
  }
};

const updateScheduledExport = async (req, res, next) => {
  try {
    const { exportId } = req.params;
    const result = await scheduledExportService.updateScheduledExport(
      exportId,
      req.user.id,
      req.body
    );
    successResponse(res, { export: result });
  } catch (error) {
    logger.error('Update scheduled export error:', error);
    next(error);
  }
};

const deleteScheduledExport = async (req, res, next) => {
  try {
    const { exportId } = req.params;
    const result = await scheduledExportService.deleteScheduledExport(
      exportId,
      req.user.id
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete scheduled export error:', error);
    next(error);
  }
};

const runExportNow = async (req, res, next) => {
  try {
    const { exportId } = req.params;
    const result = await scheduledExportService.runExportNow(
      exportId,
      req.user.id
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Run export error:', error);
    next(error);
  }
};

const getExportLogs = async (req, res, next) => {
  try {
    const { exportId } = req.params;
    const { page, limit } = req.query;

    const result = await scheduledExportService.getExportLogs(exportId, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get export logs error:', error);
    next(error);
  }
};

const createApiToken = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const result = await apiTokenService.createApiToken(
      teamId,
      req.user.id,
      req.body
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Create API token error:', error);
    next(error);
  }
};

const getTeamTokens = async (req, res, next) => {
  try {
    const { teamId } = req.params;
    const tokens = await apiTokenService.getTeamTokens(teamId, req.user.id);
    successResponse(res, { tokens });
  } catch (error) {
    logger.error('Get team tokens error:', error);
    next(error);
  }
};

const revokeToken = async (req, res, next) => {
  try {
    const { teamId, tokenId } = req.params;
    const result = await apiTokenService.revokeToken(
      tokenId,
      teamId,
      req.user.id
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Revoke token error:', error);
    next(error);
  }
};

const previewImport = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const filePath = req.file?.path;

    if (!filePath) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
    }

    const result = await importService.previewImport(formId, filePath);
    successResponse(res, result);
  } catch (error) {
    logger.error('Preview import error:', error);
    next(error);
  }
};

const executeImport = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { fieldMapping, fileName } = req.body;
    const filePath = req.file?.path;

    if (!filePath) {
      return res.status(400).json({
        success: false,
        error: 'No file uploaded',
      });
    }

    const result = await importService.executeImport(
      formId,
      req.user.id,
      filePath,
      fieldMapping,
      fileName
    );

    successResponse(res, result);
  } catch (error) {
    logger.error('Execute import error:', error);
    next(error);
  }
};

const getImportHistory = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const { page, limit } = req.query;

    const result = await importService.getImportHistory(formId, {
      page: page ? parseInt(page) : undefined,
      limit: limit ? parseInt(limit) : undefined,
    });

    successResponse(res, result);
  } catch (error) {
    logger.error('Get import history error:', error);
    next(error);
  }
};

const getImportRecord = async (req, res, next) => {
  try {
    const { importId } = req.params;
    const record = await importService.getImportRecord(importId);
    successResponse(res, { record });
  } catch (error) {
    logger.error('Get import record error:', error);
    next(error);
  }
};

module.exports = {
  getWebhookLogs,
  createScheduledExport,
  updateScheduledExport,
  deleteScheduledExport,
  runExportNow,
  getExportLogs,
  createApiToken,
  getTeamTokens,
  revokeToken,
  previewImport,
  executeImport,
  getImportHistory,
  getImportRecord,
};
