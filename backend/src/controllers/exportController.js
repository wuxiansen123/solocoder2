const exportService = require('../services/exportService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const exportToCSV = async (req, res, next) => {
  try {
    const { formId } = req.params;
    await exportService.exportToCSV(formId, req.user.id, res);
  } catch (error) {
    logger.error('Export to CSV error:', error);
    next(error);
  }
};

const exportToExcel = async (req, res, next) => {
  try {
    const { formId } = req.params;
    await exportService.exportToExcel(formId, req.user.id, res);
  } catch (error) {
    logger.error('Export to Excel error:', error);
    next(error);
  }
};

const getExportStats = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const stats = await exportService.getExportStats(formId, req.user.id);
    successResponse(res, stats);
  } catch (error) {
    logger.error('Get export stats error:', error);
    next(error);
  }
};

module.exports = {
  exportToCSV,
  exportToExcel,
  getExportStats,
};
