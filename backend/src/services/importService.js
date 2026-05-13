const XLSX = require('xlsx');
const path = require('path');
const fs = require('fs');
const { Form, Submission, FormField, ImportRecord } = require('../models');
const submissionService = require('./submissionService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const parseExcelFile = async (filePath) => {
  const workbook = XLSX.readFile(filePath);
  const sheetName = workbook.SheetNames[0];
  const worksheet = workbook.Sheets[sheetName];
  const data = XLSX.utils.sheet_to_json(worksheet);
  return data;
};

const previewImport = async (formId, filePath) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const fields = await FormField.findAll({
    where: {
      formId,
      versionNumber: form.currentVersion,
    },
    order: [['position', 'ASC']],
  });

  const data = await parseExcelFile(filePath);

  if (!data || data.length === 0) {
    return {
      columns: [],
      preview: [],
      suggestions: [],
      totalRows: 0,
    };
  }

  const columns = Object.keys(data[0]);
  const preview = data.slice(0, 5);

  const suggestions = columns.map((column) => {
    const matchingField = fields.find(
      (f) =>
        f.config?.label === column ||
        f.fieldId === column ||
        f.config?.label?.toLowerCase() === column.toLowerCase()
    );

    return {
      column,
      suggestedFieldId: matchingField?.fieldId || null,
      suggestedFieldLabel: matchingField?.config?.label || null,
      isRequired: matchingField?.config?.required || false,
    };
  });

  return {
    columns,
    preview,
    suggestions,
    totalRows: data.length,
  };
};

const executeImport = async (formId, userId, filePath, fieldMapping, fileName) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const importRecord = await ImportRecord.create({
    formId,
    userId,
    fileName,
    status: 'processing',
    fieldMapping,
    startedAt: new Date(),
  });

  try {
    const fields = await FormField.findAll({
      where: {
        formId,
        versionNumber: form.currentVersion,
      },
    });

    const data = await parseExcelFile(filePath);
    const totalCount = data.length;
    let successCount = 0;
    let failedCount = 0;
    const errorDetails = [];

    for (let index = 0; index < data.length; index++) {
      try {
        const row = data[index];
        const submissionData = {};

        for (const [columnName, fieldId] of Object.entries(fieldMapping)) {
          if (!fieldId) continue;

          const value = row[columnName];
          if (value === undefined || value === null) continue;

          submissionData[fieldId] = value;
        }

        const fieldsForValidation = fields.map((f) => ({
          id: f.fieldId,
          type: f.fieldType,
          config: f.config,
        }));

        const validationErrors = submissionService.validateSubmission(
          fieldsForValidation,
          submissionData
        );

        if (validationErrors) {
          failedCount++;
          errorDetails.push({
            row: index + 2,
            errors: validationErrors,
          });
          continue;
        }

        await Submission.create({
          formId,
          versionNumber: form.currentVersion,
          submitterId: userId,
          data: submissionData,
          approvalStatus: form.approvalConfig?.isEnabled ? 'pending_approval' : 'approved',
        });

        successCount++;

      } catch (error) {
        failedCount++;
        errorDetails.push({
          row: index + 2,
          error: error.message,
        });
      }
    }

    await importRecord.update({
      status: 'completed',
      totalCount,
      successCount,
      failedCount,
      errorDetails,
      finishedAt: new Date(),
    });

    return {
      importRecord,
      totalCount,
      successCount,
      failedCount,
    };

  } catch (error) {
    await importRecord.update({
      status: 'failed',
      errorDetails: [{ error: error.message }],
      finishedAt: new Date(),
    });

    throw error;
  }
};

const getImportHistory = async (formId, options = {}) => {
  const { page = 1, limit = 20 } = options;
  const offset = (page - 1) * limit;

  const { count, rows } = await ImportRecord.findAndCountAll({
    where: { formId },
    order: [['created_at', 'DESC']],
    offset,
    limit,
  });

  return {
    records: rows,
    pagination: {
      page,
      limit,
      total: count,
      totalPages: Math.ceil(count / limit),
    },
  };
};

const getImportRecord = async (importId) => {
  const record = await ImportRecord.findByPk(importId);
  if (!record) {
    throw new AppError('Import record not found', 404);
  }
  return record;
};

module.exports = {
  parseExcelFile,
  previewImport,
  executeImport,
  getImportHistory,
  getImportRecord,
};
