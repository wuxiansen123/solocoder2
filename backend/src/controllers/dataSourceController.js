const dataSourceService = require('../services/dataSourceService');
const logger = require('../utils/logger');

const getAll = async (req, res, next) => {
  try {
    const dataSources = await dataSourceService.getAllDataSources(req.user.id);
    res.json(dataSources);
  } catch (error) {
    next(error);
  }
};

const getById = async (req, res, next) => {
  try {
    const dataSource = await dataSourceService.getDataSourceById(req.params.id, req.user.id);
    res.json(dataSource);
  } catch (error) {
    next(error);
  }
};

const create = async (req, res, next) => {
  try {
    const dataSource = await dataSourceService.createDataSource(req.body, req.user.id);
    res.status(201).json(dataSource);
  } catch (error) {
    next(error);
  }
};

const update = async (req, res, next) => {
  try {
    const dataSource = await dataSourceService.updateDataSource(req.params.id, req.body, req.user.id);
    res.json(dataSource);
  } catch (error) {
    next(error);
  }
};

const remove = async (req, res, next) => {
  try {
    await dataSourceService.deleteDataSource(req.params.id, req.user.id);
    res.json({ success: true });
  } catch (error) {
    next(error);
  }
};

const testConnection = async (req, res, next) => {
  try {
    const result = await dataSourceService.testDataSourceConnection(req.params.id, req.user.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const testConnectionConfig = async (req, res, next) => {
  try {
    const result = await dataSourceService.testDataSourceConnectionByConfig(req.body);
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const executeQuery = async (req, res, next) => {
  try {
    const result = await dataSourceService.executeQuery(
      req.params.id,
      req.body,
      req.user.id
    );
    res.json(result);
  } catch (error) {
    next(error);
  }
};

const getQueryTemplates = async (req, res, next) => {
  try {
    const templates = await dataSourceService.getQueryTemplates(req.params.id, req.user.id);
    res.json(templates);
  } catch (error) {
    next(error);
  }
};

const createQueryTemplate = async (req, res, next) => {
  try {
    const template = await dataSourceService.createQueryTemplate(
      req.params.id,
      req.body,
      req.user.id
    );
    res.status(201).json(template);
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
  testConnection,
  testConnectionConfig,
  executeQuery,
  getQueryTemplates,
  createQueryTemplate,
};
