import { Response } from 'express';
import {
  createWorkflow,
  addNode,
  addEdge,
  getWorkflowWithNodes,
  listWorkflows,
  triggerWorkflow
} from '../models/Workflow';
import { db } from '../config';
import { AuthRequest } from '../middleware/auth';
import logger from '../utils/logger';

export const createWorkflowHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { name, description } = req.body;

    if (!name) {
      return res.status(400).json({ code: 400, message: 'Workflow name is required', data: null });
    }

    const workflow = await createWorkflow({
      tenant_id: tenantId,
      name,
      description,
      status: 'draft',
      created_by: req.user?.id
    });

    logger.info('Workflow created', { workflowId: workflow.id, tenantId });
    res.json({ code: 0, message: 'success', data: workflow });
  } catch (error) {
    logger.error('Failed to create workflow', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const addNodeHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const workflowId = parseInt(req.params.id);
    const { name, task_id, input_mapping, output_mapping, position_x, position_y, condition_expression } = req.body;

    if (isNaN(workflowId)) {
      return res.status(400).json({ code: 400, message: 'Invalid workflow ID', data: null });
    }

    const workflow = await getWorkflowWithNodes(tenantId, workflowId);
    if (!workflow) {
      return res.status(404).json({ code: 404, message: 'Workflow not found', data: null });
    }

    const node = await addNode({
      workflow_id: workflowId,
      name,
      task_id,
      in_degree: 0,
      out_degree: 0,
      input_mapping,
      output_mapping,
      position_x: position_x || 0,
      position_y: position_y || 0,
      condition_expression
    });

    logger.info('Node added to workflow', { nodeId: node.id, workflowId, tenantId });
    res.json({ code: 0, message: 'success', data: node });
  } catch (error) {
    logger.error('Failed to add node', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const addEdgeHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const workflowId = parseInt(req.params.id);
    const { source_node_id, target_node_id, condition_expression } = req.body;

    if (isNaN(workflowId) || !source_node_id || !target_node_id) {
      return res.status(400).json({ code: 400, message: 'Invalid parameters', data: null });
    }

    const workflow = await getWorkflowWithNodes(tenantId, workflowId);
    if (!workflow) {
      return res.status(404).json({ code: 404, message: 'Workflow not found', data: null });
    }

    const edge = await addEdge({
      workflow_id: workflowId,
      source_node_id,
      target_node_id,
      condition_expression
    });

    logger.info('Edge added to workflow', { edgeId: edge.id, workflowId, tenantId });
    res.json({ code: 0, message: 'success', data: edge });
  } catch (error) {
    logger.error('Failed to add edge', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getWorkflowHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const workflowId = parseInt(req.params.id);

    if (isNaN(workflowId)) {
      return res.status(400).json({ code: 400, message: 'Invalid workflow ID', data: null });
    }

    const workflow = await getWorkflowWithNodes(tenantId, workflowId);
    if (!workflow) {
      return res.status(404).json({ code: 404, message: 'Workflow not found', data: null });
    }

    res.json({ code: 0, message: 'success', data: workflow });
  } catch (error) {
    logger.error('Failed to get workflow', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listWorkflowsHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { status } = req.query;

    const workflows = await listWorkflows(tenantId, status as string);
    res.json({ code: 0, message: 'success', data: workflows });
  } catch (error) {
    logger.error('Failed to list workflows', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const triggerWorkflowHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const workflowId = parseInt(req.params.id);
    const { context } = req.body;

    if (isNaN(workflowId)) {
      return res.status(400).json({ code: 400, message: 'Invalid workflow ID', data: null });
    }

    const instance = await triggerWorkflow(
      tenantId,
      workflowId,
      'manual',
      req.user?.id,
      context || {}
    );

    logger.info('Workflow triggered', { workflowInstanceId: instance.id, tenantId });
    res.json({ code: 0, message: 'success', data: instance });
  } catch (error: any) {
    logger.error('Failed to trigger workflow', error);
    res.status(500).json({ code: 500, message: error.message || 'Internal server error', data: null });
  }
};

export const publishWorkflowHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const workflowId = parseInt(req.params.id);

    if (isNaN(workflowId)) {
      return res.status(400).json({ code: 400, message: 'Invalid workflow ID', data: null });
    }

    const result = await db.query(
      `UPDATE workflows SET status = 'published', version = version + 1, updated_at = NOW()
       WHERE id = $1 AND tenant_id = $2
       RETURNING *`,
      [workflowId, tenantId]
    );

    if (result.rows.length === 0) {
      return res.status(404).json({ code: 404, message: 'Workflow not found', data: null });
    }

    logger.info('Workflow published', { workflowId, tenantId });
    res.json({ code: 0, message: 'success', data: result.rows[0] });
  } catch (error) {
    logger.error('Failed to publish workflow', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const listWorkflowInstancesHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const { workflow_id, status, page = 1, page_size = 20 } = req.query;

    const conditions: string[] = ['tenant_id = $1'];
    const params: any[] = [tenantId];
    let paramIndex = 2;

    if (workflow_id) {
      conditions.push(`workflow_id = $${paramIndex}`);
      params.push(parseInt(workflow_id as string));
      paramIndex++;
    }

    if (status) {
      conditions.push(`status = $${paramIndex}`);
      params.push(status);
      paramIndex++;
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;
    const offset = (parseInt(page as string) - 1) * parseInt(page_size as string);

    const result = await db.query(
      `SELECT * FROM workflow_instances ${whereClause} ORDER BY created_at DESC LIMIT $${paramIndex} OFFSET $${paramIndex + 1}`,
      [...params, parseInt(page_size as string), offset]
    );

    const countResult = await db.query(
      `SELECT COUNT(*) FROM workflow_instances ${whereClause}`,
      params
    );

    res.json({
      code: 0,
      message: 'success',
      data: {
        items: result.rows,
        total: parseInt(countResult.rows[0].count),
        page: parseInt(page as string),
        page_size: parseInt(page_size as string)
      }
    });
  } catch (error) {
    logger.error('Failed to list workflow instances', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};

export const getWorkflowInstanceHandler = async (req: AuthRequest, res: Response) => {
  try {
    const tenantId = req.tenant_id || 1;
    const instanceId = parseInt(req.params.id);

    if (isNaN(instanceId)) {
      return res.status(400).json({ code: 400, message: 'Invalid instance ID', data: null });
    }

    const instanceResult = await db.query(
      `SELECT * FROM workflow_instances WHERE id = $1 AND tenant_id = $2`,
      [instanceId, tenantId]
    );

    if (instanceResult.rows.length === 0) {
      return res.status(404).json({ code: 404, message: 'Workflow instance not found', data: null });
    }

    const nodeInstancesResult = await db.query(
      `SELECT wni.*, wn.name FROM workflow_node_instances wni
       JOIN workflow_nodes wn ON wni.node_id = wn.id
       WHERE wni.workflow_instance_id = $1
       ORDER BY wni.created_at`,
      [instanceId]
    );

    res.json({
      code: 0,
      message: 'success',
      data: {
        instance: instanceResult.rows[0],
        node_instances: nodeInstancesResult.rows
      }
    });
  } catch (error) {
    logger.error('Failed to get workflow instance', error);
    res.status(500).json({ code: 500, message: 'Internal server error', data: null });
  }
};
