const {
  WorkflowConfig,
  WorkflowState,
  WorkflowTransition,
  WorkflowPermission,
  WorkflowCondition,
  WorkflowAction
} = require('../models');
const logger = require('../utils/logger');
const { globalCache } = require('../utils/MultiLevelCache');
const { globalMonitor } = require('../utils/PerformanceMonitor');

class WorkflowStateMachineCache {
  constructor() {
    this.stateMachines = new Map();
    this.projectTypeMapping = new Map();
    this.lastRefresh = new Map();
    this.refreshInterval = 300000;
  }

  static async getStateMachineForProject(organizationId, projectIdOrType) {
    const timer = globalMonitor.createTimer('wf_get_sm');

    let projectType;
    if (typeof projectIdOrType === 'number') {
      const { Project } = require('../models');
      const project = await Project.findByPk(projectIdOrType, {
        attributes: ['id', 'project_type']
      });
      if (!project) {
        projectType = 'default';
      } else {
        projectType = project.project_type || 'default';
      }
    } else {
      projectType = projectIdOrType || 'default';
    }

    const cacheKey = `wf_sm:${organizationId}:${projectType}`;

    const cached = globalCache.localCache.get(cacheKey);
    if (cached) {
      timer.end();
      logger.silly(`[WorkflowCache] Cache HIT for ${cacheKey}`);
      return cached;
    }

    const stateMachine = await this.buildStateMachine(organizationId, projectType);

    if (stateMachine) {
      globalCache.localCache.set(cacheKey, stateMachine, 300);
    }

    timer.end();
    logger.debug(`[WorkflowCache] Cache MISS, built state machine for ${projectType}`);
    return stateMachine;
  }

  static async buildStateMachine(organizationId, projectType = 'default') {
    const timer = globalMonitor.createTimer('wf_build_sm');

    let workflow = await WorkflowConfig.findOne({
      where: {
        organization_id: organizationId,
        project_type: projectType,
        is_active: true,
        deleted_at: null
      },
      order: [['version', 'DESC']]
    });

    if (!workflow) {
      workflow = await WorkflowConfig.findOne({
        where: {
          organization_id: organizationId,
          is_active: true,
          deleted_at: null
        },
        order: [['version', 'DESC']]
      });
    }

    if (!workflow) {
      const defaultSM = this.getDefaultStateMachine();
      timer.end();
      return defaultSM;
    }

    const [states, transitions, permissions, conditions, actions] = await Promise.all([
      WorkflowState.findAll({
        where: { workflow_config_id: workflow.id, deleted_at: null },
        order: [['sort_order', 'ASC']]
      }),
      WorkflowTransition.findAll({
        where: { workflow_config_id: workflow.id, deleted_at: null }
      }),
      WorkflowPermission.findAll({
        where: { workflow_transition_id: { [require('sequelize').Op.in]: transitions.map(t => t.id) } }
      }),
      WorkflowCondition.findAll({
        where: { workflow_transition_id: { [require('sequelize').Op.in]: transitions.map(t => t.id) } }
      }),
      WorkflowAction.findAll({
        where: { workflow_transition_id: { [require('sequelize').Op.in]: transitions.map(t => t.id) } }
      })
    ]);

    const stateMap = new Map();
    for (const state of states) {
      stateMap.set(state.id, {
        id: state.id,
        name: state.name,
        key: state.state_key,
        color: state.color,
        isInitial: state.is_initial,
        isFinal: state.is_final,
        sortOrder: state.sort_order
      });
    }

    const keyToStateMap = new Map();
    for (const state of states) {
      keyToStateMap.set(state.state_key, stateMap.get(state.id));
    }

    const transitionMap = new Map();
    for (const trans of transitions) {
      const fromState = stateMap.get(trans.from_state_id);
      const toState = stateMap.get(trans.to_state_id);

      if (fromState && toState) {
        transitionMap.set(trans.id, {
          id: trans.id,
          name: trans.name,
          fromState: fromState,
          toState: toState,
          fromStateKey: fromState.key,
          toStateKey: toState.key,
          permissions: [],
          conditions: [],
          actions: []
        });
      }
    }

    for (const perm of permissions) {
      const trans = transitionMap.get(perm.workflow_transition_id);
      if (trans) {
        trans.permissions.push({
          type: perm.permission_type,
          role: perm.role,
          fieldValue: perm.field_value,
          expression: perm.expression
        });
      }
    }

    for (const cond of conditions) {
      const trans = transitionMap.get(cond.workflow_transition_id);
      if (trans) {
        trans.conditions.push({
          type: cond.condition_type,
          field: cond.field_name,
          operator: cond.operator,
          value: cond.value,
          expression: cond.expression
        });
      }
    }

    for (const action of actions) {
      const trans = transitionMap.get(action.workflow_transition_id);
      if (trans) {
        trans.actions.push({
          type: action.action_type,
          field: action.target_field,
          value: action.target_value,
          role: action.assign_role,
          userId: action.assign_user_id,
          notification: action.notification_template
        });
      }
    }

    const outgoingTransitions = new Map();
    for (const state of states) {
      outgoingTransitions.set(state.id, []);
    }

    for (const [transId, trans] of transitionMap) {
      const list = outgoingTransitions.get(trans.fromState.id) || [];
      list.push(trans);
      outgoingTransitions.set(trans.fromState.id, list);
    }

    const initialState = states.find(s => s.is_initial);

    const stateMachine = {
      workflowId: workflow.id,
      workflowName: workflow.name,
      projectType,
      version: workflow.version,
      initialState: initialState ? {
        id: initialState.id,
        key: initialState.state_key,
        name: initialState.name
      } : null,
      states: Array.from(stateMap.values()),
      stateMap: keyToStateMap,
      transitions: Array.from(transitionMap.values()),
      transitionMap: new Map(
        Array.from(transitionMap.entries()).map(([id, t]) => [t.name, t])
      ),
      outgoingTransitions,
      permissions: permissions.map(p => ({
        transitionId: p.workflow_transition_id,
        type: p.permission_type,
        role: p.role
      })),
      conditions: conditions.map(c => ({
        transitionId: c.workflow_transition_id,
        type: c.condition_type,
        field: c.field_name
      })),
      actions: actions.map(a => ({
        transitionId: a.workflow_transition_id,
        type: a.action_type
      })),
      builtAt: new Date()
    };

    timer.end();
    logger.info(`[WorkflowCache] Built state machine ${workflow.name}: ${states.length} states, ${transitions.length} transitions`);

    return stateMachine;
  }

  static getDefaultStateMachine() {
    const states = [
      { id: 1, key: 'pending', name: '待处理', color: '#gray', isInitial: true, isFinal: false },
      { id: 2, key: 'in_progress', name: '进行中', color: '#blue', isInitial: false, isFinal: false },
      { id: 3, key: 'review', name: '审核中', color: '#orange', isInitial: false, isFinal: false },
      { id: 4, key: 'completed', name: '已完成', color: '#green', isInitial: false, isFinal: true },
      { id: 5, key: 'cancelled', name: '已取消', color: '#red', isInitial: false, isFinal: true }
    ];

    const transitions = [
      { id: 1, name: 'start', fromStateKey: 'pending', toStateKey: 'in_progress' },
      { id: 2, name: 'submit_review', fromStateKey: 'in_progress', toStateKey: 'review' },
      { id: 3, name: 'approve', fromStateKey: 'review', toStateKey: 'completed' },
      { id: 4, name: 'reject', fromStateKey: 'review', toStateKey: 'in_progress' },
      { id: 5, name: 'cancel', fromStateKey: 'pending', toStateKey: 'cancelled' },
      { id: 6, name: 'cancel', fromStateKey: 'in_progress', toStateKey: 'cancelled' },
      { id: 7, name: 'reopen', fromStateKey: 'completed', toStateKey: 'in_progress' }
    ];

    const stateMap = new Map();
    for (const s of states) {
      stateMap.set(s.key, s);
    }

    const transMap = new Map();
    const outgoingTransitions = new Map();

    for (const s of states) {
      outgoingTransitions.set(s.id, []);
    }

    for (const t of transitions) {
      const from = stateMap.get(t.fromStateKey);
      const to = stateMap.get(t.toStateKey);

      const fullTrans = {
        ...t,
        fromState: from,
        toState: to,
        permissions: [],
        conditions: [],
        actions: []
      };

      transMap.set(t.name, fullTrans);

      const list = outgoingTransitions.get(from.id) || [];
      list.push(fullTrans);
      outgoingTransitions.set(from.id, list);
    }

    return {
      workflowId: 0,
      workflowName: 'Default Workflow',
      projectType: 'default',
      version: 1,
      initialState: states[0],
      states,
      stateMap,
      transitions,
      transitionMap: transMap,
      outgoingTransitions,
      permissions: [],
      conditions: [],
      actions: [],
      builtAt: new Date(),
      isDefault: true
    };
  }

  static getAvailableTransitions(stateMachine, currentStateKey, userId, userRole) {
    const timer = globalMonitor.createTimer('wf_available_transitions');

    const currentState = stateMachine.stateMap.get(currentStateKey);
    if (!currentState) {
      timer.end();
      return [];
    }

    const outgoing = stateMachine.outgoingTransitions.get(currentState.id) || [];

    const available = [];
    for (const trans of outgoing) {
      if (this.checkTransitionPermission(trans, userId, userRole)) {
        available.push({
          id: trans.id,
          name: trans.name,
          toState: trans.toState,
          toStateKey: trans.toStateKey
        });
      }
    }

    timer.end();
    return available;
  }

  static checkTransitionPermission(transition, userId, userRole) {
    if (transition.permissions.length === 0) {
      return true;
    }

    for (const perm of transition.permissions) {
      switch (perm.type) {
        case 'role':
          if (perm.role === 'any' || perm.role === userRole) {
            return true;
          }
          break;
        case 'user':
          if (perm.fieldValue === String(userId)) {
            return true;
          }
          break;
        case 'admin':
          if (userRole === 'admin') {
            return true;
          }
          break;
        case 'manager':
          if (userRole === 'manager' || userRole === 'admin') {
            return true;
          }
          break;
      }
    }

    return false;
  }

  static async invalidateCache(organizationId, projectType = null) {
    if (projectType) {
      const cacheKey = `wf_sm:${organizationId}:${projectType}`;
      globalCache.localCache.del(cacheKey);
      logger.debug(`[WorkflowCache] Invalidated cache for ${organizationId}:${projectType}`);
    } else {
      const keys = globalCache.localCache.keys();
      const prefix = `wf_sm:${organizationId}:`;
      for (const key of keys) {
        if (key.startsWith(prefix)) {
          globalCache.localCache.del(key);
        }
      }
      logger.debug(`[WorkflowCache] Invalidated all caches for ${organizationId}`);
    }
  }

  static async preloadForOrganization(organizationId, projectTypes = ['default']) {
    logger.info(`[WorkflowCache] Preloading for org ${organizationId}: ${projectTypes.join(', ')}`);

    const results = [];
    for (const pt of projectTypes) {
      try {
        const sm = await this.buildStateMachine(organizationId, pt);
        const cacheKey = `wf_sm:${organizationId}:${pt}`;
        globalCache.localCache.set(cacheKey, sm, 600);
        results.push({ projectType: pt, success: true });
      } catch (error) {
        results.push({ projectType: pt, success: false, error: error.message });
        logger.error(`[WorkflowCache] Failed to preload ${pt}:`, error.message);
      }
    }

    return results;
  }

  static getCacheStats() {
    const keys = globalCache.localCache.keys();
    const wfKeys = keys.filter(k => k.startsWith('wf_sm:'));

    return {
      cachedStateMachines: wfKeys.length,
      allLocalCacheKeys: keys.length,
      cacheStats: globalCache.getStats()
    };
  }
}

module.exports = WorkflowStateMachineCache;
