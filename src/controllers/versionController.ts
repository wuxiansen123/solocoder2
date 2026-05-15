import { Response } from 'express';
import {
  createTaskVersion,
  getTaskVersions,
  getTaskVersionById,
  archiveTaskVersion,
  createCanaryConfig,
  updateCanaryWeight,
  rollbackCanary,
  getActiveCanaryConfig,
  checkCanaryHealth,
  compareVersions,
  releaseVersion,
} from '../models/TaskVersion';
import { AuthRequest } from '../middleware/auth';
import logger from '../utils/logger';

export const createTaskVersionHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const taskId = parseInt(req.params.id);
    const { handler_code_base64, params } = req.body;

    if (isNaN(taskId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    if (!handler_code_base64) {
      return res.status(400).json({ code: 400, message: 'Handler code is required', data: null });
    }

    const version = await createTaskVersion(
      taskId,
      handler_code_base64,
      params || {},
      req.user?.id || 0
    );

    logger.info('Task version created', { versionId: version.id, taskId, tenantId });
    res.json({ code: 0, message: 'success', data: version });
  } catch (error) {
    logger.error('Failed to create task version', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getTaskVersionsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);

    if (isNaN(taskId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    const versions = await getTaskVersions(taskId);
    res.json({ code: 0, message: 'success', data: versions });
  } catch (error) {
    logger.error('Failed to get task versions', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getTaskVersionHandler = async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);
    const versionId = parseInt(req.params.versionId);

    if (isNaN(taskId) || isNaN(versionId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task or version ID', data: null });
    }

    const version = await getTaskVersionById(taskId, versionId);

    if (!version) {
      return res.status(404).json({ code: 404, message: 'Task version not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: version });
  } catch (error) {
    logger.error('Failed to get task version', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const archiveTaskVersionHandler = async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);
    const versionId = parseInt(req.params.versionId);

    if (isNaN(taskId) || isNaN(versionId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task or version ID', data: null });
    }

    const archived = await archiveTaskVersion(taskId, versionId);

    if (!archived) {
      return res.status(404).json({ code: 404, message: 'Task version not found', data: null });
    }

    logger.info('Task version archived', { versionId, taskId });
    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to archive task version', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const releaseVersionHandler = async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);
    const versionId = parseInt(req.params.versionId);

    if (isNaN(taskId) || isNaN(versionId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task or version ID', data: null });
    }

    const released = await releaseVersion(taskId, versionId);

    if (!released) {
      return res.status(404).json({ code: 404, message: 'Task version not found', data: null });
    }

    logger.info('Task version released', { versionId, taskId });
    res.json({ code: 0, message: 'success', data: null });
  } catch (error) {
    logger.error('Failed to release task version', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const createCanaryConfigHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const taskId = parseInt(req.params.id);
    const { version_id, weight_percent } = req.body;

    if (isNaN(taskId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    if (!version_id || weight_percent === undefined) {
      return res.status(400).json({ code: 400, message: 'Version ID and weight percent are required', data: null });
    }

    const config = await createCanaryConfig(
      taskId,
      version_id,
      weight_percent,
      req.user?.id || 0
    );

    logger.info('Canary config created', { configId: config.id, taskId, tenantId });
    res.json({ code: 0, message: 'success', data: config });
  } catch (error) {
    logger.error('Failed to create canary config', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const updateCanaryWeightHandler = async (req: AuthRequest, res: Response) => {
  try {
    const configId = parseInt(req.params.configId);
    const { weight_percent } = req.body;

    if (isNaN(configId)) {
      return res.status(400).json({ code: 400, message: 'Invalid config ID', data: null });
    }

    if (weight_percent === undefined) {
      return res.status(400).json({ code: 400, message: 'Weight percent is required', data: null });
    }

    const config = await updateCanaryWeight(configId, weight_percent);

    if (!config) {
      return res.status(404).json({ code: 404, message: 'Canary config not found', data: null });
    }

    logger.info('Canary weight updated', { configId, weight_percent });
    res.json({ code: 0, message: 'success', data: config });
  } catch (error) {
    logger.error('Failed to update canary weight', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const rollbackCanaryHandler = async (req: AuthRequest, res: Response) => {
  try {
    const configId = parseInt(req.params.configId);

    if (isNaN(configId)) {
      return res.status(400).json({ code: 400, message: 'Invalid config ID', data: null });
    }

    const config = await rollbackCanary(configId);

    if (!config) {
      return res.status(404).json({ code: 404, message: 'Canary config not found', data: null });
    }

    logger.info('Canary rolled back', { configId });
    res.json({ code: 0, message: 'success', data: config });
  } catch (error) {
    logger.error('Failed to rollback canary', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getCanaryStatusHandler = async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);

    if (isNaN(taskId)) {
      return res.status(400).json({ code: 400, message: 'Invalid task ID', data: null });
    }

    const config = await getActiveCanaryConfig(taskId);

    if (!config) {
      return res.json({ code: 0, message: 'success', data: null });
    }

    const health = await checkCanaryHealth(config.id!);

    res.json({
      code: 0,
      message: 'success',
      data: {
        config,
        health
      }
    });
  } catch (error) {
    logger.error('Failed to get canary status', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const compareVersionsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const taskId = parseInt(req.params.id);
    const { v1, v2 } = req.query;

    if (isNaN(taskId) || !v1 || !v2) {
      return res.status(400).json({ code: 400, message: 'Task ID and both version IDs are required', data: null });
    }

    const comparison = await compareVersions(
      taskId,
      parseInt(v1 as string),
      parseInt(v2 as string)
    );

    if (!comparison) {
      return res.status(404).json({ code: 404, message: 'One or both versions not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: comparison });
  } catch (error) {
    logger.error('Failed to compare versions', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
