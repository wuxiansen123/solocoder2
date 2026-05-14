const Joi = require('joi');
const { ChartAnnotation, Chart, AdhocQueryHistory, DataSource } = require('../models');
const DataSourceService = require('../services/dataSourceService');
const logger = require('../utils/logger');

const annotationSchema = Joi.object({
  chartId: Joi.string().uuid().required(),
  type: Joi.string().valid('event', 'annotation', 'milestone').default('annotation'),
  label: Joi.string().max(200).required(),
  description: Joi.string().allow('', null),
  annotationTime: Joi.date().required(),
  xValue: Joi.string().max(255).allow(null),
  yValue: Joi.number().allow(null),
  color: Joi.string().max(20).default('#3b82f6'),
  icon: Joi.string().max(50).allow('', null),
  isPublic: Joi.boolean().default(false),
});

async function listAnnotations(req, res) {
  try {
    const { chartId, startTime, endTime, type } = req.query;

    const where = { chartId };
    if (startTime) where.annotationTime = { $gte: new Date(startTime) };
    if (endTime) where.annotationTime = { ...where.annotationTime, $lte: new Date(endTime) };
    if (type) where.type = type;

    const annotations = await ChartAnnotation.findAll({
      where,
      order: [['annotationTime', 'ASC']],
    });

    res.json({ success: true, data: annotations });
  } catch (error) {
    logger.error(`List annotations error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list annotations' });
  }
}

async function createAnnotation(req, res) {
  try {
    const { error, value } = annotationSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const chart = await Chart.findByPk(value.chartId);
    if (!chart) {
      return res.status(404).json({ success: false, error: 'Chart not found' });
    }

    const annotation = await ChartAnnotation.create({
      ...value,
      createdBy: req.user.id,
    });

    res.status(201).json({ success: true, data: annotation });
  } catch (error) {
    logger.error(`Create annotation error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to create annotation' });
  }
}

async function updateAnnotation(req, res) {
  try {
    const { id } = req.params;
    const { error, value } = annotationSchema.validate(req.body, { presence: 'optional' });
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const annotation = await ChartAnnotation.findOne({ where: { id, createdBy: req.user.id } });
    if (!annotation) {
      return res.status(404).json({ success: false, error: 'Annotation not found' });
    }

    await annotation.update(value);

    res.json({ success: true, data: annotation });
  } catch (error) {
    logger.error(`Update annotation error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to update annotation' });
  }
}

async function deleteAnnotation(req, res) {
  try {
    const { id } = req.params;
    const annotation = await ChartAnnotation.findOne({ where: { id, createdBy: req.user.id } });

    if (!annotation) {
      return res.status(404).json({ success: false, error: 'Annotation not found' });
    }

    await annotation.destroy();

    res.json({ success: true, message: 'Annotation deleted' });
  } catch (error) {
    logger.error(`Delete annotation error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to delete annotation' });
  }
}

async function executeAdhocQuery(req, res) {
  try {
    const { dataSourceId, sqlQuery, dashboardId } = req.body;

    if (!dataSourceId || !sqlQuery) {
      return res.status(400).json({ success: false, error: 'dataSourceId and sqlQuery are required' });
    }

    const startTime = Date.now();
    const result = await DataSourceService.executeQuery(dataSourceId, sqlQuery, {});
    const executionTimeMs = Date.now() - startTime;

    const history = await AdhocQueryHistory.create({
      userId: req.user.id,
      dataSourceId,
      dashboardId,
      sqlQuery,
      resultPreview: result.rows?.slice(0, 10) || [],
      executionTimeMs,
      rowCount: result.rows?.length || 0,
    });

    res.json({
      success: true,
      data: {
        result,
        executionTimeMs,
        historyId: history.id,
      },
    });
  } catch (error) {
    logger.error(`Adhoc query error: ${error.message}`);
    res.status(500).json({ success: false, error: error.message });
  }
}

async function listAdhocQueryHistory(req, res) {
  try {
    const { page = 1, pageSize = 20, dataSourceId, dashboardId } = req.query;
    const offset = (page - 1) * pageSize;

    const where = { userId: req.user.id, isSaved: false };
    if (dataSourceId) where.dataSourceId = dataSourceId;
    if (dashboardId) where.dashboardId = dashboardId;

    const { count, rows } = await AdhocQueryHistory.findAndCountAll({
      where,
      include: [
        { model: DataSource, as: 'dataSource', attributes: ['id', 'name', 'type'] },
      ],
      offset,
      limit: parseInt(pageSize),
      order: [['createdAt', 'DESC']],
    });

    res.json({
      success: true,
      data: {
        items: rows,
        total: count,
        page: parseInt(page),
        pageSize: parseInt(pageSize),
      },
    });
  } catch (error) {
    logger.error(`List adhoc history error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list query history' });
  }
}

async function saveAdhocQuery(req, res) {
  try {
    const { id } = req.params;
    const { name } = req.body;

    const history = await AdhocQueryHistory.findOne({ where: { id, userId: req.user.id } });
    if (!history) {
      return res.status(404).json({ success: false, error: 'Query not found' });
    }

    await history.update({ isSaved: true, savedName: name });

    res.json({ success: true, data: history });
  } catch (error) {
    logger.error(`Save adhoc query error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to save query' });
  }
}

module.exports = {
  listAnnotations,
  createAnnotation,
  updateAnnotation,
  deleteAnnotation,
  executeAdhocQuery,
  listAdhocQueryHistory,
  saveAdhocQuery,
};
