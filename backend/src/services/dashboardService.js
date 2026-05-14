const Joi = require('joi');
const { Dashboard, Chart, DashboardPermission, DataSource } = require('../models');
const dataSourcePoolService = require('./dataSourcePoolService');
const dataSourceService = require('./dataSourceService');
const logger = require('../utils/logger');

const dashboardSchema = Joi.object({
  title: Joi.string().min(1).max(200).required(),
  description: Joi.string().allow('').optional(),
  layout: Joi.array().items(Joi.object()).default([]),
  refreshInterval: Joi.number().integer().valid(10000, 30000, 60000, 300000).default(60000),
  isPublic: Joi.boolean().default(false),
  teamId: Joi.string().uuid().allow(null).optional(),
});

const chartSchema = Joi.object({
  title: Joi.string().min(1).max(200).required(),
  chartType: Joi.string().valid('line', 'bar', 'pie', 'area', 'table', 'metric', 'trend').required(),
  dataSourceId: Joi.string().uuid().required(),
  sqlQuery: Joi.string().required(),
  variableValues: Joi.object().default({}),
  fieldMapping: Joi.object().default({}),
  chartConfig: Joi.object().default({}),
  fixedFilters: Joi.array().default([]),
  linkFilters: Joi.array().default([]),
  gridX: Joi.number().integer().min(0).default(0),
  gridY: Joi.number().integer().min(0).default(0),
  gridW: Joi.number().integer().min(1).max(12).default(6),
  gridH: Joi.number().integer().min(1).max(10).default(4),
});

const PERMISSION_LEVELS = {
  viewer: 1,
  editor: 2,
  admin: 3,
};

const hasPermission = async (dashboardId, userId, requiredLevel = 'viewer') => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) return false;

  if (dashboard.createdBy === userId) {
    return true;
  }

  const permission = await DashboardPermission.findOne({
    where: { dashboardId, userId },
  });

  if (permission) {
    return PERMISSION_LEVELS[permission.permissionLevel] >= PERMISSION_LEVELS[requiredLevel];
  }

  return false;
};

const getAllDashboards = async (userId) => {
  const ownedDashboards = await Dashboard.findAll({
    where: { createdBy: userId },
    order: [['updatedAt', 'DESC']],
  });

  const sharedPermissions = await DashboardPermission.findAll({
    where: { userId },
    include: [{ model: Dashboard, as: 'dashboard' }],
  });

  const sharedDashboards = sharedPermissions
    .map(p => p.dashboard)
    .filter(d => d && !d.deletedAt);

  const allDashboards = [
    ...ownedDashboards.map(d => ({ ...d.toJSON(), isOwner: true })),
    ...sharedDashboards.map(d => ({ ...d.toJSON(), isOwner: false })),
  ];

  return allDashboards.sort((a, b) => new Date(b.updatedAt) - new Date(a.updatedAt));
};

const getDashboardById = async (id, userId) => {
  const dashboard = await Dashboard.findByPk(id, {
    include: [
      {
        model: Chart,
        as: 'charts',
        where: { deletedAt: null },
        required: false,
        order: [['orderIndex', 'ASC']],
      },
    ],
  });

  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const hasAccess = await hasPermission(id, userId, 'viewer');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'Access denied' };
    }
  }

  return {
    ...dashboard.toJSON(),
    isOwner: dashboard.createdBy === userId,
  };
};

const createDashboard = async (data, userId) => {
  const { error, value } = dashboardSchema.validate(data);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const dashboard = await Dashboard.create({
    ...value,
    createdBy: userId,
  });

  logger.info(`Dashboard created: ${dashboard.title} by user ${userId}`);

  return getDashboardById(dashboard.id, userId);
};

const updateDashboard = async (id, data, userId) => {
  const dashboard = await Dashboard.findByPk(id);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const hasAccess = await hasPermission(id, userId, 'editor');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'Edit permission required' };
    }
  }

  await dashboard.update(data);

  logger.info(`Dashboard updated: ${id} by user ${userId}`);

  return getDashboardById(id, userId);
};

const deleteDashboard = async (id, userId) => {
  const dashboard = await Dashboard.findByPk(id);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const hasAccess = await hasPermission(id, userId, 'admin');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'Admin permission required' };
    }
  }

  await dashboard.destroy();

  logger.info(`Dashboard deleted: ${id} by user ${userId}`);

  return { success: true };
};

const createChart = async (dashboardId, data, userId) => {
  const dashboard = await Dashboard.findByPk(dashboardId);
  if (!dashboard) {
    throw { statusCode: 404, message: 'Dashboard not found' };
  }

  if (dashboard.createdBy !== userId) {
    const hasAccess = await hasPermission(dashboardId, userId, 'editor');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'Edit permission required' };
    }
  }

  const { error, value } = chartSchema.validate(data);
  if (error) {
    throw { statusCode: 400, message: error.details[0].message };
  }

  const chart = await Chart.create({
    ...value,
    dashboardId,
    createdBy: userId,
  });

  logger.info(`Chart created: ${chart.title} in dashboard ${dashboardId}`);

  return chart;
};

const updateChart = async (chartId, data, userId) => {
  const chart = await Chart.findByPk(chartId);
  if (!chart) {
    throw { statusCode: 404, message: 'Chart not found' };
  }

  if (chart.createdBy !== userId) {
    const hasAccess = await hasPermission(chart.dashboardId, userId, 'editor');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'Edit permission required' };
    }
  }

  await chart.update(data);

  logger.info(`Chart updated: ${chartId}`);

  return chart;
};

const deleteChart = async (chartId, userId) => {
  const chart = await Chart.findByPk(chartId);
  if (!chart) {
    throw { statusCode: 404, message: 'Chart not found' };
  }

  if (chart.createdBy !== userId) {
    const hasAccess = await hasPermission(chart.dashboardId, userId, 'editor');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'Edit permission required' };
    }
  }

  await chart.destroy();

  logger.info(`Chart deleted: ${chartId}`);

  return { success: true };
};

const getChartData = async (chartId, userId, linkFilterValues = {}) => {
  const chart = await Chart.findByPk(chartId, {
    include: [{ model: DataSource, as: 'dataSource' }],
  });

  if (!chart || !chart.dataSource) {
    throw { statusCode: 404, message: 'Chart or data source not found' };
  }

  if (chart.createdBy !== userId) {
    const hasAccess = await hasPermission(chart.dashboardId, userId, 'viewer');
    if (!hasAccess) {
      throw { statusCode: 403, message: 'View permission required' };
    }
  }

  const variables = {
    ...chart.variableValues,
    ...linkFilterValues,
  };

  let sql = chart.sqlQuery;
  
  Object.entries(variables).forEach(([key, value]) => {
    const regex = new RegExp(`\\{\\{\\s*${key}\\s*\\}\\}`, 'g');
    if (Array.isArray(value)) {
      const escapedValues = value.map(v => `'${String(v).replace(/'/g, "''")}'`).join(', ');
      sql = sql.replace(regex, escapedValues);
    } else if (typeof value === 'string') {
      sql = sql.replace(regex, `'${value.replace(/'/g, "''")}'`);
    } else if (value !== undefined && value !== null) {
      sql = sql.replace(regex, String(value));
    }
  });

  const result = await dataSourcePoolService.executeQuery(chart.dataSource, sql, 500);

  return {
    chartId,
    data: result.rows,
    columns: result.columns,
    totalCount: result.totalCount,
    fieldMapping: chart.fieldMapping,
    chartConfig: chart.chartConfig,
    fetchedAt: new Date().toISOString(),
  };
};

const getDashboardAllChartsData = async (dashboardId, userId, linkFilters = {}) => {
  const charts = await Chart.findAll({
    where: { dashboardId, deletedAt: null },
    include: [{ model: DataSource, as: 'dataSource' }],
  });

  const results = await Promise.allSettled(
    charts.map(async (chart) => {
      try {
        const chartLinkFilters = linkFilters[chart.id] || {};
        return await getChartData(chart.id, userId, chartLinkFilters);
      } catch (error) {
        logger.error(`Error fetching chart ${chart.id}:`, error);
        return {
          chartId: chart.id,
          error: error.message,
          data: [],
          columns: [],
          totalCount: 0,
        };
      }
    })
  );

  return results.map((result, index) => {
    if (result.status === 'fulfilled') {
      return result.value;
    }
    return {
      chartId: charts[index].id,
      error: result.reason?.message || 'Unknown error',
      data: [],
      columns: [],
      totalCount: 0,
    };
  });
};

module.exports = {
  getAllDashboards,
  getDashboardById,
  createDashboard,
  updateDashboard,
  deleteDashboard,
  createChart,
  updateChart,
  deleteChart,
  getChartData,
  getDashboardAllChartsData,
  hasPermission,
};
