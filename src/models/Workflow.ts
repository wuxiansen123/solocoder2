import { db } from '../config';
import { v4 as uuidv4 } from 'uuid';

export interface Workflow {
  id?: number;
  tenant_id: number;
  name: string;
  description?: string;
  version: number;
  status: 'draft' | 'published' | 'archived';
  created_by?: number;
  created_at?: Date;
  updated_at?: Date;
}

export interface WorkflowNode {
  id?: number;
  workflow_id: number;
  name: string;
  task_id?: number;
  in_degree: number;
  out_degree: number;
  condition_expression?: string;
  input_mapping: Record<string, any>;
  output_mapping: Record<string, any>;
  position_x: number;
  position_y: number;
  created_at?: Date;
}

export interface WorkflowEdge {
  id?: number;
  workflow_id: number;
  source_node_id: number;
  target_node_id: number;
  condition_expression?: string;
  created_at?: Date;
}

export interface WorkflowInstance {
  id?: number;
  workflow_id: number;
  version: number;
  tenant_id: number;
  status: 'running' | 'success' | 'failed' | 'paused';
  trigger_type: 'manual' | 'scheduled' | 'api';
  triggered_by?: number;
  started_at?: Date;
  completed_at?: Date;
  context: Record<string, any>;
  trace_id: string;
}

export interface WorkflowNodeInstance {
  id?: number;
  workflow_instance_id: number;
  node_id: number;
  task_instance_id?: number;
  status: 'pending' | 'running' | 'success' | 'failed' | 'skipped';
  output?: Record<string, any>;
  error_message?: string;
  started_at?: Date;
  completed_at?: Date;
  created_at?: Date;
}

export const createWorkflow = async (workflow: Omit<Workflow, 'id' | 'version' | 'created_at' | 'updated_at'>): Promise<Workflow> => {
  const result = await db.query(
    `INSERT INTO workflows (tenant_id, name, description, version, status, created_by, created_at, updated_at)
     VALUES ($1, $2, $3, 1, $4, $5, NOW(), NOW())
     RETURNING *`,
    [workflow.tenant_id, workflow.name, workflow.description, workflow.status || 'draft', workflow.created_by]
  );
  return result.rows[0];
};

export const addNode = async (node: Omit<WorkflowNode, 'id' | 'created_at'>): Promise<WorkflowNode> => {
  const result = await db.query(
    `INSERT INTO workflow_nodes 
     (workflow_id, name, task_id, in_degree, out_degree, condition_expression,
      input_mapping, output_mapping, position_x, position_y, created_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, NOW())
     RETURNING *`,
    [
      node.workflow_id,
      node.name,
      node.task_id,
      node.in_degree || 0,
      node.out_degree || 0,
      node.condition_expression,
      JSON.stringify(node.input_mapping || {}),
      JSON.stringify(node.output_mapping || {}),
      node.position_x || 0,
      node.position_y || 0
    ]
  );
  return result.rows[0];
};

export const addEdge = async (edge: Omit<WorkflowEdge, 'id' | 'created_at'>): Promise<WorkflowEdge> => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const result = await client.query(
      `INSERT INTO workflow_edges (workflow_id, source_node_id, target_node_id, condition_expression, created_at)
       VALUES ($1, $2, $3, $4, NOW())
       RETURNING *`,
      [edge.workflow_id, edge.source_node_id, edge.target_node_id, edge.condition_expression]
    );

    await client.query(
      `UPDATE workflow_nodes SET out_degree = out_degree + 1 WHERE id = $1`,
      [edge.source_node_id]
    );
    await client.query(
      `UPDATE workflow_nodes SET in_degree = in_degree + 1 WHERE id = $1`,
      [edge.target_node_id]
    );

    await client.query('COMMIT');
    return result.rows[0];
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const getWorkflowWithNodes = async (tenantId: number, workflowId: number) => {
  const workflowResult = await db.query(
    `SELECT * FROM workflows WHERE id = $1 AND tenant_id = $2`,
    [workflowId, tenantId]
  );

  if (workflowResult.rows.length === 0) {
    return null;
  }

  const nodesResult = await db.query(
    `SELECT * FROM workflow_nodes WHERE workflow_id = $1 ORDER BY id`,
    [workflowId]
  );

  const edgesResult = await db.query(
    `SELECT * FROM workflow_edges WHERE workflow_id = $1 ORDER BY id`,
    [workflowId]
  );

  return {
    workflow: workflowResult.rows[0],
    nodes: nodesResult.rows,
    edges: edgesResult.rows
  };
};

export const listWorkflows = async (tenantId: number, status?: string) => {
  let query = `SELECT * FROM workflows WHERE tenant_id = $1`;
  const params: any[] = [tenantId];

  if (status) {
    query += ` AND status = $2`;
    params.push(status);
  }

  query += ` ORDER BY updated_at DESC`;

  const result = await db.query(query, params);
  return result.rows;
};

export const triggerWorkflow = async (
  tenantId: number,
  workflowId: number,
  triggerType: 'manual' | 'scheduled' | 'api',
  triggeredBy?: number,
  initialContext: Record<string, any> = {}
): Promise<WorkflowInstance> => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const workflowResult = await client.query(
      `SELECT * FROM workflows WHERE id = $1 AND tenant_id = $2 AND status = 'published'`,
      [workflowId, tenantId]
    );

    if (workflowResult.rows.length === 0) {
      throw new Error('Workflow not found or not published');
    }

    const workflow = workflowResult.rows[0];
    const traceId = uuidv4();

    const instanceResult = await client.query(
      `INSERT INTO workflow_instances 
       (workflow_id, version, tenant_id, status, trigger_type, triggered_by, started_at, context, trace_id)
       VALUES ($1, $2, $3, 'running', $4, $5, NOW(), $6, $7)
       RETURNING *`,
      [workflowId, workflow.version, tenantId, triggerType, triggeredBy, JSON.stringify(initialContext), traceId]
    );

    const instance = instanceResult.rows[0];

    const nodesResult = await client.query(
      `SELECT * FROM workflow_nodes WHERE workflow_id = $1 ORDER BY id`,
      [workflowId]
    );

    for (const node of nodesResult.rows) {
      await client.query(
        `INSERT INTO workflow_node_instances 
         (workflow_instance_id, node_id, status, created_at)
         VALUES ($1, $2, $3, NOW())`,
        [instance.id, node.id, node.in_degree === 0 ? 'pending' : 'pending']
      );
    }

    await client.query('COMMIT');

    setTimeout(async () => {
      await processWorkflowInstance(instance.id);
    }, 0);

    return instance;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

const evaluateCondition = (condition: string, context: Record<string, any>): boolean => {
  if (!condition) return true;

  try {
    const func = new Function('ctx', `return ${condition.replace(/\$\{/g, 'ctx.').replace(/\}/g, '')}`);
    return func(context);
  } catch {
    return true;
  }
};

export const processWorkflowInstance = async (instanceId: number) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const instanceResult = await client.query(
      `SELECT * FROM workflow_instances WHERE id = $1 FOR UPDATE`,
      [instanceId]
    );

    if (instanceResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return;
    }

    const instance = instanceResult.rows[0];
    const context = typeof instance.context === 'string' ? JSON.parse(instance.context) : instance.context;

    const nodeInstancesResult = await client.query(
      `SELECT wni.*, wn.name, wn.task_id, wn.input_mapping, wn.output_mapping
       FROM workflow_node_instances wni
       JOIN workflow_nodes wn ON wni.node_id = wn.id
       WHERE wni.workflow_instance_id = $1
       FOR UPDATE`,
      [instanceId]
    );

    const nodeInstances = nodeInstancesResult.rows;

    const pendingNodes = nodeInstances.filter((n: any) => n.status === 'pending');

    for (const pendingNode of pendingNodes) {
      const incomingEdgesResult = await client.query(
        `SELECT we.*, source_wni.status as source_status, source_wni.output as source_output
         FROM workflow_edges we
         JOIN workflow_node_instances source_wni ON we.source_node_id = source_wni.node_id
         WHERE we.target_node_id = $1 AND source_wni.workflow_instance_id = $2`,
        [pendingNode.node_id, instanceId]
      );

      const allDependenciesCompleted = incomingEdgesResult.rows.every(
        (edge: any) => edge.source_status === 'success'
      );

      if (!allDependenciesCompleted) continue;

      let shouldExecute = true;
      for (const edge of incomingEdgesResult.rows) {
        if (edge.condition_expression) {
          const edgeContext = { ...context, nodeOutput: edge.source_output };
          if (!evaluateCondition(edge.condition_expression, edgeContext)) {
            shouldExecute = false;
            break;
          }
        }
      }

      if (!shouldExecute) {
        await client.query(
          `UPDATE workflow_node_instances SET status = 'skipped', completed_at = NOW() WHERE id = $1`,
          [pendingNode.id]
        );
        continue;
      }

      if (pendingNode.task_id) {
        const nodeInputMapping = typeof pendingNode.input_mapping === 'string'
          ? JSON.parse(pendingNode.input_mapping)
          : pendingNode.input_mapping;

        const taskParams: Record<string, any> = {};
        for (const [key, value] of Object.entries(nodeInputMapping)) {
          if (typeof value === 'string' && value.startsWith('${') && value.endsWith('}')) {
            const path = value.slice(2, -1).split('.');
            let val = context;
            for (const p of path) {
              val = val?.[p];
            }
            taskParams[key] = val;
          } else {
            taskParams[key] = value;
          }
        }

        const taskResult = await client.query(
          `INSERT INTO task_instances 
           (tenant_id, task_id, scheduled_at, status, trace_id, retry_count, max_retry_count, created_at)
           VALUES ($1, $2, NOW(), 'pending', $3, 0, 3, NOW())
           RETURNING *`,
          [instance.tenant_id, pendingNode.task_id, instance.trace_id]
        );

        await client.query(
          `UPDATE workflow_node_instances 
           SET status = 'running', task_instance_id = $1, started_at = NOW()
           WHERE id = $2`,
          [taskResult.rows[0].id, pendingNode.id]
        );
      }
    }

    const runningCount = nodeInstances.filter((n: any) => n.status === 'running').length;
    const successCount = nodeInstances.filter((n: any) => n.status === 'success').length;
    const failedCount = nodeInstances.filter((n: any) => n.status === 'failed').length;
    const skippedCount = nodeInstances.filter((n: any) => n.status === 'skipped').length;
    const pendingCount = nodeInstances.filter((n: any) => n.status === 'pending').length;

    if (failedCount > 0) {
      await client.query(
        `UPDATE workflow_instances SET status = 'failed', completed_at = NOW() WHERE id = $1`,
        [instanceId]
      );
    } else if (pendingCount === 0 && runningCount === 0) {
      await client.query(
        `UPDATE workflow_instances SET status = 'success', completed_at = NOW() WHERE id = $1`,
        [instanceId]
      );
    }

    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};

export const completeNodeTask = async (
  instanceId: number,
  nodeId: number,
  success: boolean,
  output?: Record<string, any>,
  errorMessage?: string
) => {
  const client = await db.connect();
  try {
    await client.query('BEGIN');

    const nodeInstanceResult = await client.query(
      `SELECT wni.*, wi.context
       FROM workflow_node_instances wni
       JOIN workflow_instances wi ON wni.workflow_instance_id = wi.id
       WHERE wni.workflow_instance_id = $1 AND wni.node_id = $2
       FOR UPDATE`,
      [instanceId, nodeId]
    );

    if (nodeInstanceResult.rows.length === 0) {
      await client.query('ROLLBACK');
      return;
    }

    const nodeInstance = nodeInstanceResult.rows[0];
    let context = typeof nodeInstance.context === 'string' ? JSON.parse(nodeInstance.context) : nodeInstance.context;

    const newStatus = success ? 'success' : 'failed';

    await client.query(
      `UPDATE workflow_node_instances 
       SET status = $1, completed_at = NOW(), output = $2, error_message = $3
       WHERE id = $4`,
      [newStatus, output ? JSON.stringify(output) : null, errorMessage, nodeInstance.id]
    );

    if (success && output) {
      const nodeResult = await client.query(
        `SELECT wn.name, wn.output_mapping FROM workflow_nodes wn WHERE wn.id = $1`,
        [nodeId]
      );

      const node = nodeResult.rows[0];
      const outputMapping = typeof node.output_mapping === 'string'
        ? JSON.parse(node.output_mapping)
        : node.output_mapping;

      for (const [key, value] of Object.entries(outputMapping)) {
        if (output.hasOwnProperty(key)) {
          context[value as string] = output[key];
        }
      }

      await client.query(
        `UPDATE workflow_instances SET context = $1 WHERE id = $2`,
        [JSON.stringify(context), instanceId]
      );
    }

    await client.query('COMMIT');

    await processWorkflowInstance(instanceId);
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
};
