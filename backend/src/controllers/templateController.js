const Joi = require('joi');
const { DashboardTemplate, DashboardTemplateLink, Dashboard, Chart } = require('../models');
const logger = require('../utils/logger');

const templateSchema = Joi.object({
  name: Joi.string().max(200).required(),
  description: Joi.string().allow('', null),
  category: Joi.string().valid(
    'business', 'operations', 'system', 'user_behavior',
    'finance', 'marketing', 'sales', 'general'
  ).default('general'),
  icon: Joi.string().max(100).allow('', null),
  previewImageUrl: Joi.string().max(500).allow('', null),
  templateData: Joi.object().required(),
  isPublic: Joi.boolean().default(false),
});

async function listTemplates(req, res) {
  try {
    const { page = 1, pageSize = 20, category, isPreset, isPublic } = req.query;
    const offset = (page - 1) * pageSize;

    const where = {};
    if (category) where.category = category;
    if (isPreset !== undefined) where.isPreset = isPreset === 'true';
    if (isPublic !== undefined) where.isPublic = isPublic === 'true';

    const { count, rows } = await DashboardTemplate.findAndCountAll({
      where,
      offset,
      limit: parseInt(pageSize),
      order: [
        ['isPreset', 'DESC'],
        ['usageCount', 'DESC'],
        ['createdAt', 'DESC'],
      ],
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
    logger.error(`List templates error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to list templates' });
  }
}

async function getTemplate(req, res) {
  try {
    const { id } = req.params;
    const template = await DashboardTemplate.findByPk(id);

    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    if (!template.isPreset && !template.isPublic && template.createdBy !== req.user.id) {
      return res.status(403).json({ success: false, error: 'Access denied' });
    }

    res.json({ success: true, data: template });
  } catch (error) {
    logger.error(`Get template error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to get template' });
  }
}

async function createTemplate(req, res) {
  try {
    const { error, value } = templateSchema.validate(req.body);
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const template = await DashboardTemplate.create({
      ...value,
      createdBy: req.user.id,
      isPreset: false,
      usageCount: 0,
    });

    res.status(201).json({ success: true, data: template });
  } catch (error) {
    logger.error(`Create template error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to create template' });
  }
}

async function updateTemplate(req, res) {
  try {
    const { id } = req.params;
    const { error, value } = templateSchema.validate(req.body, { presence: 'optional' });
    if (error) {
      return res.status(400).json({ success: false, error: error.details[0].message });
    }

    const template = await DashboardTemplate.findOne({ where: { id, createdBy: req.user.id } });
    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    if (template.isPreset) {
      return res.status(403).json({ success: false, error: 'Cannot modify preset templates' });
    }

    await template.update(value);

    res.json({ success: true, data: template });
  } catch (error) {
    logger.error(`Update template error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to update template' });
  }
}

async function deleteTemplate(req, res) {
  try {
    const { id } = req.params;
    const template = await DashboardTemplate.findOne({ where: { id, createdBy: req.user.id } });

    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    if (template.isPreset) {
      return res.status(403).json({ success: false, error: 'Cannot delete preset templates' });
    }

    await template.destroy();

    res.json({ success: true, message: 'Template deleted' });
  } catch (error) {
    logger.error(`Delete template error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to delete template' });
  }
}

async function exportDashboardToTemplate(req, res) {
  try {
    const { dashboardId } = req.params;
    const { name, description, category, includeCharts = true } = req.body;

    const dashboard = await Dashboard.findOne({
      where: { id: dashboardId, createdBy: req.user.id },
      include: includeCharts ? [{ model: Chart, as: 'charts' }] : [],
    });

    if (!dashboard) {
      return res.status(404).json({ success: false, error: 'Dashboard not found' });
    }

    const templateData = {
      dashboard: {
        name: dashboard.name,
        description: dashboard.description,
        layout: dashboard.layout,
        globalVariables: dashboard.globalVariables,
        theme: dashboard.theme,
        refreshInterval: dashboard.refreshInterval,
      },
      dataSourceReferences: [],
      charts: includeCharts ? dashboard.charts.map((chart) => ({
        title: chart.title,
        chartType: chart.chartType,
        dataSourceId: chart.dataSourceId,
        queryTemplateId: chart.queryTemplateId,
        sqlQuery: chart.sqlQuery,
        variableMappings: chart.variableMappings,
        chartConfig: chart.chartConfig,
        layout: chart.layout,
      })) : [],
    };

    const existingDataSources = new Set();
    includeCharts && dashboard.charts.forEach((chart) => {
      if (chart.dataSourceId && !existingDataSources.has(chart.dataSourceId)) {
        existingDataSources.add(chart.dataSourceId);
        templateData.dataSourceReferences.push({
          dataSourceId: chart.dataSourceId,
        });
      }
    });

    res.json({
      success: true,
      data: {
        templateData,
        dashboardId,
        exportedAt: new Date().toISOString(),
      },
    });
  } catch (error) {
    logger.error(`Export dashboard template error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to export template' });
  }
}

async function importTemplateToDashboard(req, res) {
  try {
    const { templateId } = req.params;
    const { name, dataSourceMappings = {}, syncEnabled = false } = req.body;

    const template = await DashboardTemplate.findByPk(templateId);
    if (!template) {
      return res.status(404).json({ success: false, error: 'Template not found' });
    }

    const templateData = template.templateData;
    if (!templateData || !templateData.dashboard) {
      return res.status(400).json({ success: false, error: 'Invalid template data' });
    }

    const dashboard = await Dashboard.create({
      name: name || templateData.dashboard.name,
      description: templateData.dashboard.description,
      layout: templateData.dashboard.layout || [],
      globalVariables: templateData.dashboard.globalVariables || {},
      theme: templateData.dashboard.theme,
      refreshInterval: templateData.dashboard.refreshInterval,
      createdBy: req.user.id,
    });

    if (templateData.charts) {
      for (const chartData of templateData.charts) {
        let mappedDataSourceId = chartData.dataSourceId;
        if (dataSourceMappings && dataSourceMappings[chartData.dataSourceId]) {
          mappedDataSourceId = dataSourceMappings[chartData.dataSourceId];
        }

        await Chart.create({
          dashboardId: dashboard.id,
          title: chartData.title,
          chartType: chartData.chartType,
          dataSourceId: mappedDataSourceId,
          queryTemplateId: chartData.queryTemplateId,
          sqlQuery: chartData.sqlQuery,
          variableMappings: chartData.variableMappings,
          chartConfig: chartData.chartConfig,
          layout: chartData.layout,
          createdBy: req.user.id,
        });
      }
    }

    await DashboardTemplateLink.create({
      dashboardId: dashboard.id,
      templateId: template.id,
      templateVersion: template.version,
      syncEnabled,
    });

    await template.update({ usageCount: (template.usageCount || 0) + 1 });

    res.status(201).json({ success: true, data: { dashboardId: dashboard.id } });
  } catch (error) {
    logger.error(`Import template error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to import template' });
  }
}

async function getTemplateCategories(req, res) {
  try {
    const categories = [
      { id: 'business', name: '业务总览' },
      { id: 'operations', name: '运营数据' },
      { id: 'system', name: '系统监控' },
      { id: 'user_behavior', name: '用户行为' },
      { id: 'finance', name: '财务报表' },
      { id: 'marketing', name: '营销效果' },
      { id: 'sales', name: '销售分析' },
      { id: 'general', name: '综合仪表盘' },
    ];

    res.json({ success: true, data: categories });
  } catch (error) {
    logger.error(`Get template categories error: ${error.message}`);
    res.status(500).json({ success: false, error: 'Failed to get categories' });
  }
}

module.exports = {
  listTemplates,
  getTemplate,
  createTemplate,
  updateTemplate,
  deleteTemplate,
  exportDashboardToTemplate,
  importTemplateToDashboard,
  getTemplateCategories,
};
