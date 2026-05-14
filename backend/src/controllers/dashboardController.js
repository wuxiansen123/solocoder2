const dashboardService = require('../services/dashboardService');
const logger = require('../utils/logger');

const getAll = async (req, res, next) => {
  try {
    const dashboards = await dashboardService.getAllDashboards(req.user.id);
    res.json(dashboards);
  } catch (error) {
    next(error);
  }
};

const getById = async (req, res, next) => {
  try {
    const dashboard = await dashboardService.getDashboardById(req.params.id, req.user.id);
    res.json(dashboard);
  } catch (error) {
    next(error);
  }
};

const create = async (req, res, next) => {
  try {
    const dashboard = await dashboardService.createDashboard(req.body, req.user.id);
    res.status(201).json(dashboard);
  } catch (error) {
    next(error);
  }
};

const update = async (req, res, next) => {
  try {
    const dashboard = await dashboardService.updateDashboard(req.params.id, req.body, req.user.id);
    res.json(dashboard);
  } catch (error) {
    next(error);
  }
};

const remove = async (req, res, next) => {
  try {
    await dashboardService.deleteDashboard(req.params.id, req.user.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

const createChart = async (req, res, next) => {
  try {
    const chart = await dashboardService.createChart(
      req.params.dashboardId,
      req.body,
      req.user.id
    );
    res.status(201).json(chart);
  } catch (error) {
    next(error);
  }
};

const updateChart = async (req, res, next) => {
  try {
    const chart = await dashboardService.updateChart(req.params.chartId, req.body, req.user.id);
    res.json(chart);
  } catch (error) {
    next(error);
  }
};

const deleteChart = async (req, res, next) => {
  try {
    await dashboardService.deleteChart(req.params.chartId, req.user.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

const getChartData = async (req, res, next) => {
  try {
    const data = await dashboardService.getChartData(
      req.params.chartId,
      req.user.id,
      req.body?.linkFilterValues || {}
    );
    res.json(data);
  } catch (error) {
    next(error);
  }
};

const getDashboardAllChartsData = async (req, res, next) => {
  try {
    const data = await dashboardService.getDashboardAllChartsData(
      req.params.dashboardId,
      req.user.id,
      req.body?.linkFilters || {}
    );
    res.json(data);
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getAll,
  getById,
  create,
  update,
  remove,
  createChart,
  updateChart,
  deleteChart,
  getChartData,
  getDashboardAllChartsData,
};
