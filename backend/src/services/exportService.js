const { PassThrough } = require('stream');
const { createObjectCsvWriter } = require('csv-writer');
const ExcelJS = require('exceljs');
const { Form, FormField, Submission, UploadedFile } = require('../models');
const formService = require('./formService');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getFormFieldsForExport = async (formId) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const version = form.publishedVersion || form.currentVersion;

  const fields = await FormField.findAll({
    where: {
      formId,
      versionNumber: version,
    },
    order: [['position', 'ASC']],
  });

  return fields.map((f) => ({
    id: f.fieldId,
    type: f.fieldType,
    label: f.config?.label || f.fieldId,
  }));
};

const formatFieldValue = (field, value) => {
  if (value === null || value === undefined) {
    return '';
  }

  switch (field.type) {
    case 'checkbox':
      if (Array.isArray(value)) {
        return value.join(', ');
      }
      return String(value);

    case 'file':
      if (typeof value === 'object' && value.fileName) {
        return value.fileName;
      }
      return String(value);

    case 'date':
      if (value) {
        return new Date(value).toISOString().split('T')[0];
      }
      return '';

    default:
      return String(value);
  }
};

const getSubmissionsStream = async (formId, userId, fields) => {
  const canManage = await formService.canManageSubmissions(formId, userId);
  if (!canManage) {
    throw new AppError('Access denied', 403);
  }

  const stream = new PassThrough({ objectMode: true });

  (async () => {
    try {
      let offset = 0;
      const batchSize = 100;

      while (true) {
        const submissions = await Submission.findAll({
          where: { formId },
          include: [
            {
              model: UploadedFile,
              as: 'files',
            },
          ],
          order: [['created_at', 'ASC']],
          offset,
          limit: batchSize,
        });

        if (submissions.length === 0) {
          break;
        }

        for (const submission of submissions) {
          const row = {
            submission_id: submission.id,
            submitted_at: submission.created_at.toISOString(),
            submitter_ip: submission.submitterIp || '',
          };

          for (const field of fields) {
            row[field.id] = formatFieldValue(field, submission.data?.[field.id]);
          }

          stream.write(row);
        }

        offset += batchSize;
      }

      stream.end();
    } catch (error) {
      stream.emit('error', error);
    }
  })();

  return stream;
};

const exportToCSV = async (formId, userId, res) => {
  const fields = await getFormFieldsForExport(formId);
  const form = await Form.findByPk(formId);

  const headers = [
    { id: 'submission_id', title: '提交ID' },
    { id: 'submitted_at', title: '提交时间' },
    { id: 'submitter_ip', title: '提交IP' },
    ...fields.map((f) => ({ id: f.id, title: f.label })),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${form.title || 'submissions'}.csv"`);

  res.write('\uFEFF');

  res.write(headers.map((h) => h.title).join(',') + '\n');

  const stream = await getSubmissionsStream(formId, userId, fields);

  stream.on('data', (row) => {
    const csvRow = [
      row.submission_id,
      row.submitted_at,
      row.submitter_ip,
      ...fields.map((f) => {
        const value = row[f.id];
        if (typeof value === 'string' && (value.includes(',') || value.includes('"') || value.includes('\n'))) {
          return `"${value.replace(/"/g, '""')}"`;
        }
        return value;
      }),
    ].join(',') + '\n';
    res.write(csvRow);
  });

  stream.on('end', () => {
    res.end();
  });

  stream.on('error', (error) => {
    logger.error('CSV export error:', error);
    res.status(500).json({ success: false, error: 'Export failed' });
  });

  return null;
};

const exportToExcel = async (formId, userId, res) => {
  const fields = await getFormFieldsForExport(formId);
  const form = await Form.findByPk(formId);
  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet('提交记录');

  const headers = [
    { header: '提交ID', key: 'submission_id', width: 36 },
    { header: '提交时间', key: 'submitted_at', width: 25 },
    { header: '提交IP', key: 'submitter_ip', width: 20 },
    ...fields.map((f) => ({ header: f.label, key: f.id, width: 20 })),
  ];

  worksheet.columns = headers;

  worksheet.getRow(1).font = { bold: true };

  const stream = await getSubmissionsStream(formId, userId, fields);
  let rowNum = 2;

  stream.on('data', (row) => {
    const excelRow = worksheet.getRow(rowNum);
    excelRow.values = [
      row.submission_id,
      row.submitted_at,
      row.submitter_ip,
      ...fields.map((f) => row[f.id]),
    ];
    excelRow.commit();
    rowNum++;
  });

  stream.on('end', async () => {
    res.setHeader('Content-Type', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    res.setHeader('Content-Disposition', `attachment; filename="${form.title || 'submissions'}.xlsx"`);

    await workbook.xlsx.write(res);
    res.end();
  });

  stream.on('error', (error) => {
    logger.error('Excel export error:', error);
    res.status(500).json({ success: false, error: 'Export failed' });
  });

  return null;
};

const getExportStats = async (formId, userId) => {
  const canManage = await formService.canManageSubmissions(formId, userId);
  if (!canManage) {
    throw new AppError('Access denied', 403);
  }

  const form = await Form.findByPk(formId);
  const fields = await getFormFieldsForExport(formId);

  return {
    formTitle: form.title,
    totalSubmissions: form.submissionsCount,
    fieldsCount: fields.length,
    estimatedCsvSize: form.submissionsCount * 200 + fields.length * 50,
  };
};

module.exports = {
  exportToCSV,
  exportToExcel,
  getExportStats,
  getFormFieldsForExport,
};
