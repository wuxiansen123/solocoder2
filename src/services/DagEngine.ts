import { EventEmitter } from 'events';
import { db } from '../config/redis';
import { pool } from '../config/database';
import logger from '../utils/logger';

export interface WorkflowTopology {
  workflowId: number;
  version: number;
  nodes: {
    id: number;
    name: string;
    taskId: number;
    inDegree: number;
    position: { x: number; y: number };
  }[];
  edges: {
    id: number;
    sourceId: number;
    targetId: number;
    condition?: string;
  }[];
  topologicalOrder: number[];
  nodeDependencies: Map<number, number[]>;
  nodeDependents: Map<number, number[]>;
}

export interface NodeCompletedEvent {
  workflowInstanceId: number;
  nodeId: number;
  taskInstanceId: number;
  success: boolean;
  output?: any;
  error?: string;
}

class DagEngine extends EventEmitter {
  private isRunning: boolean = false;
  private topologyCache: Map<string, WorkflowTopology> = new Map();

  async start() {
    if (this.isRunning) return;
    this.isRunning = true;
    logger.info('DagEngine starting...');

    this.setupEventListeners();
    
    logger.info('DagEngine started');
  }

  stop() {
    this.isRunning = false;
    logger.info('DagEngine stopped');
  }

  private setupEventListeners() {
    this.on('node:completed', async (event: NodeCompletedEvent) => {
      await this.processNodeCompletion(event);
    });
  }

  async getTopology(workflowId: number, version: number): Promise<WorkflowTopology | null> {
    const cacheKey = `workflow_topology:${workflowId}:${version}`;
    
    let topology = this.topologyCache.get(cacheKey);
    if (topology) return topology;

    const cachedData = await db.get(cacheKey);
    if (cachedData) {
      topology = JSON.parse(cachedData);
      const nodeDeps = new Map<number, number[]>(topology.nodeDependencies as any);
      const nodeDepsArr = new Map<number, number[]>(topology.nodeDependents as any);
      topology.nodeDependencies = nodeDeps;
      topology.nodeDependents = nodeDepsArr;
      this.topologyCache.set(cacheKey, topology);
      return topology;
    }

    topology = await this.computeTopology(workflowId, version);
    
    if (topology) {
      await db.setex(cacheKey, 3600, JSON.stringify({
        ...topology,
        nodeDependencies: Array.from(topology.nodeDependencies.entries()),
        nodeDependents: Array.from(topology.nodeDependents.entries())
      }));
      this.topologyCache.set(cacheKey, topology);
    }

    return topology;
  }

  private async computeTopology(workflowId: number, version: number): Promise<WorkflowTopology | null> {
    const client = await pool.connect();
    
    try {
      const nodesResult = await client.query(
        `SELECT * FROM workflow_nodes WHERE workflow_id = $1`,
        [workflowId]
      );

      if (nodesResult.rows.length === 0) return null;

      const edgesResult = await client.query(
        `SELECT * FROM workflow_edges WHERE workflow_id = $1`,
        [workflowId]
      );

      const nodes = nodesResult.rows.map(n => ({
        id: n.id,
        name: n.name,
        taskId: n.task_id,
        inDegree: n.in_degree,
        position: { x: n.position_x, y: n.position_y }
      }));

      const edges = edgesResult.rows.map(e => ({
        id: e.id,
        sourceId: e.source_node_id,
        targetId: e.target_node_id,
        condition: e.condition_expression
      }));

      const nodeDependencies = new Map<number, number[]>();
      const nodeDependents = new Map<number, number[]>();

      for (const node of nodes) {
        nodeDependencies.set(node.id, []);
        nodeDependents.set(node.id, []);
      }

      for (const edge of edges) {
        nodeDependencies.get(edge.targetId)!.push(edge.sourceId);
        nodeDependents.get(edge.sourceId)!.push(edge.targetId);
      }

      const topologicalOrder = this.kahnTopologicalSort(nodes, edges);

      return {
        workflowId,
        version,
        nodes,
        edges,
        topologicalOrder,
        nodeDependencies,
        nodeDependents
      };
    } finally {
      client.release();
    }
  }

  private kahnTopologicalSort(nodes: any[], edges: any[]): number[] {
    const inDegree = new Map<number, number>();
    const adjacency = new Map<number, number[]>();

    for (const node of nodes) {
      inDegree.set(node.id, node.inDegree);
      adjacency.set(node.id, []);
    }

    for (const edge of edges) {
      adjacency.get(edge.sourceId)!.push(edge.targetId);
    }

    const queue: number[] = [];
    for (const [nodeId, degree] of inDegree.entries()) {
      if (degree === 0) {
        queue.push(nodeId);
      }
    }

    const result: number[] = [];

    while (queue.length > 0) {
      const current = queue.shift()!;
      result.push(current);

      for (const neighbor of adjacency.get(current)!) {
        const newDegree = inDegree.get(neighbor)! - 1;
        inDegree.set(neighbor, newDegree);
        
        if (newDegree === 0) {
          queue.push(neighbor);
        }
      }
    }

    return result;
  }

  private async processNodeCompletion(event: NodeCompletedEvent) {
    const client = await pool.connect();
    
    try {
      await client.query('BEGIN');

      const instanceResult = await client.query(
        `SELECT * FROM workflow_instances WHERE id = $1`,
        [event.workflowInstanceId]
      );

      if (instanceResult.rows.length === 0) {
        await client.query('ROLLBACK');
        return;
      }

      const instance = instanceResult.rows[0];
      const topology = await this.getTopology(instance.workflow_id, instance.version);

      if (!topology) {
        await client.query('ROLLBACK');
        return;
      }

      await client.query(
        `UPDATE workflow_node_instances 
         SET status = $1, completed_at = NOW(), output = $2, error_message = $3
         WHERE workflow_instance_id = $4 AND node_id = $5`,
        [
          event.success ? 'success' : 'failed',
          event.output ? JSON.stringify(event.output) : null,
          event.error || null,
          event.workflowInstanceId,
          event.nodeId
        ]
      );

      if (!event.success) {
        await client.query(
          `UPDATE workflow_instances SET status = 'failed', completed_at = NOW() WHERE id = $1`,
          [event.workflowInstanceId]
        );
        await client.query('COMMIT');
        this.emit('workflow:failed', {
          workflowInstanceId: event.workflowInstanceId,
          failedNodeId: event.nodeId,
          error: event.error
        });
        return;
      }

      const dependents = topology.nodeDependents.get(event.nodeId) || [];

      for (const dependentId of dependents) {
        const dependencies = topology.nodeDependencies.get(dependentId) || [];
        
        const allDependenciesComplete = await this.checkAllDependenciesComplete(
          client,
          event.workflowInstanceId,
          dependencies
        );

        if (allDependenciesComplete) {
          const shouldExecute = await this.evaluateConditions(
            client,
            topology,
            event.workflowInstanceId,
            dependentId,
            dependencies
          );

          if (shouldExecute) {
            const nodeInfo = topology.nodes.find(n => n.id === dependentId);
            
            if (nodeInfo && nodeInfo.taskId) {
              await this.enqueueNodeTask(client, event.workflowInstanceId, dependentId, nodeInfo.taskId, instance.tenant_id);
            }
          } else {
            await client.query(
              `UPDATE workflow_node_instances 
               SET status = 'skipped', completed_at = NOW()
               WHERE workflow_instance_id = $1 AND node_id = $2`,
              [event.workflowInstanceId, dependentId]
            );
          }
        }
      }

      const allNodesResult = await client.query(
        `SELECT status FROM workflow_node_instances WHERE workflow_instance_id = $1`,
        [event.workflowInstanceId]
      );

      const allStatuses = allNodesResult.rows.map(r => r.status);
      const allCompleted = allStatuses.every(s => ['success', 'failed', 'skipped'].includes(s));
      const anyFailed = allStatuses.some(s => s === 'failed');

      if (allCompleted) {
        const finalStatus = anyFailed ? 'failed' : 'success';
        await client.query(
          `UPDATE workflow_instances SET status = $1, completed_at = NOW() WHERE id = $2`,
          [finalStatus, event.workflowInstanceId]
        );
        
        this.emit(`workflow:${finalStatus}`, {
          workflowInstanceId: event.workflowInstanceId
        });
      }

      await client.query('COMMIT');
    } catch (error) {
      await client.query('ROLLBACK');
      logger.error('Error processing node completion', { error });
    } finally {
      client.release();
    }
  }

  private async checkAllDependenciesComplete(
    client: any,
    workflowInstanceId: number,
    dependencies: number[]
  ): Promise<boolean> {
    if (dependencies.length === 0) return true;

    const result = await client.query(
      `SELECT COUNT(*) as completed_count
       FROM workflow_node_instances
       WHERE workflow_instance_id = $1 AND node_id = ANY($2) AND status IN ('success', 'failed', 'skipped')`,
      [workflowInstanceId, dependencies]
    );

    return parseInt(result.rows[0].completed_count) === dependencies.length;
  }

  private async evaluateConditions(
    client: any,
    topology: WorkflowTopology,
    workflowInstanceId: number,
    targetNodeId: number,
    dependencies: number[]
  ): Promise<boolean> {
    for (const sourceId of dependencies) {
      const edge = topology.edges.find(e => e.sourceId === sourceId && e.targetId === targetNodeId);
      
      if (edge && edge.condition) {
        const nodeInstanceResult = await client.query(
          `SELECT output FROM workflow_node_instances 
           WHERE workflow_instance_id = $1 AND node_id = $2`,
          [workflowInstanceId, sourceId]
        );

        if (nodeInstanceResult.rows.length > 0) {
          const output = nodeInstanceResult.rows[0].output;
          
          try {
            const func = new Function('output', `return ${edge.condition}`);
            if (!func(output)) {
              return false;
            }
          } catch (error) {
            logger.error('Error evaluating condition', { condition: edge.condition, error });
            return false;
          }
        }
      }
    }

    return true;
  }

  private async enqueueNodeTask(
    client: any,
    workflowInstanceId: number,
    nodeId: number,
    taskId: number,
    tenantId: number
  ) {
    const taskResult = await client.query(
      `SELECT * FROM tasks WHERE id = $1`,
      [taskId]
    );

    if (taskResult.rows.length === 0) return;

    const task = taskResult.rows[0];

    const instanceResult = await client.query(
      `INSERT INTO task_instances 
       (tenant_id, task_id, scheduled_at, status, trace_id, retry_count, max_retry_count, created_at)
       VALUES ($1, $2, NOW(), 'pending', $3, 0, $4, NOW())
       RETURNING id`,
      [tenantId, taskId, `workflow_${workflowInstanceId}_node_${nodeId}_${Date.now()}`, task.retry_count || 3]
    );

    const taskInstanceId = instanceResult.rows[0].id;

    await client.query(
      `UPDATE workflow_node_instances 
       SET status = 'running', task_instance_id = $1, started_at = NOW()
       WHERE workflow_instance_id = $2 AND node_id = $3`,
      [taskInstanceId, workflowInstanceId, nodeId]
    );

    await db.lpush(`task:dispatch:${taskId % 1000}`, JSON.stringify({
      instance_id: taskInstanceId,
      task_id: taskId,
      created_at: Date.now()
    }));

    logger.debug('Enqueued workflow node task', { workflowInstanceId, nodeId, taskInstanceId });
  }

  async triggerWorkflow(
    workflowId: number,
    tenantId: number,
    triggerType: string = 'manual',
    triggeredBy?: number,
    initialContext: any = {}
  ): Promise<number> {
    const client = await pool.connect();
    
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
      const topology = await this.getTopology(workflowId, workflow.version);

      if (!topology) {
        throw new Error('Failed to load workflow topology');
      }

      const instanceResult = await client.query(
        `INSERT INTO workflow_instances 
         (workflow_id, version, tenant_id, status, trigger_type, triggered_by, started_at, context, trace_id)
         VALUES ($1, $2, $3, 'running', $4, $5, NOW(), $6, $7)
         RETURNING id`,
        [
          workflowId,
          workflow.version,
          tenantId,
          triggerType,
          triggeredBy,
          JSON.stringify(initialContext),
          `wf_${workflowId}_${Date.now()}`
        ]
      );

      const workflowInstanceId = instanceResult.rows[0].id;

      const startNodes = topology.nodes.filter(n => n.inDegree === 0);

      for (const node of startNodes) {
        await client.query(
          `INSERT INTO workflow_node_instances 
           (workflow_instance_id, node_id, status, created_at)
           VALUES ($1, $2, 'pending', NOW())`,
          [workflowInstanceId, node.id]
        );

        if (node.taskId) {
          await this.enqueueNodeTask(client, workflowInstanceId, node.id, node.taskId, tenantId);
        }
      }

      await client.query('COMMIT');

      this.emit('workflow:started', {
        workflowInstanceId,
        workflowId,
        tenantId
      });

      return workflowInstanceId;
    } catch (error) {
      await client.query('ROLLBACK');
      throw error;
    } finally {
      client.release();
    }
  }

  async invalidateTopologyCache(workflowId: number) {
    const keys = Array.from(this.topologyCache.keys()).filter(k => k.startsWith(`workflow_topology:${workflowId}:`));
    
    for (const key of keys) {
      this.topologyCache.delete(key);
      await db.del(key);
    }

    logger.debug('Invalidated topology cache', { workflowId });
  }
}

export default new DagEngine();
