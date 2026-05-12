const {
  WorkflowConfig,
  WorkflowState,
  WorkflowTransition,
  WorkflowPermission,
  WorkflowCondition,
  WorkflowAction,
  WorkflowVersion,
  WorkflowInstance,
  WorkflowInstanceHistory,
  Task,
  User,
  ProjectMember
} = require('../models');
const logger = require('../utils/logger');
const { cacheClient } = require('../config/redis');
const { publishNotification, publishActivity, publishTaskEvent } = require('../config/rabbitmq');
const { sequelize } = require('../config/database');
const AppError = require('../middleware/errorHandler').AppError;

const LOCK_TIMEOUT = 5000;
const CACHE_TTL = 300;

class WorkflowService {
  static async acquireLock(key) {
    if (!cacheClient) return { lockAcquired: true };
    
    try {
      const result = await cacheClient.set(key, 'locked', {
        NX: true,
        PX: LOCK_TIMEOUT
      });
      return {
        lockAcquired: result === 'OK' || result === true,
        release: async () => {
          try {
            await cacheClient.del(key);
          } catch (e) {
            logger.warn('释放锁失败:', e.message);
          }
        }
      };
    } catch (error) {
      logger.warn('获取锁失败（Redis不可用）:', error.message);
      return { lockAcquired: true, release: async () => {} };
    }
  }

  static async getWorkflowByProjectType(organizationId, projectType = 'default') {
    const cacheKey = `workflow:${organizationId}:${projectType}`;
    
    if (cacheClient) {
      try {
        const cached = await cacheClient.get(cacheKey);
        if (cached) return JSON.parse(cached);
      } catch (e) {}
    }

    const workflow = await WorkflowConfig.findOne({
      where: {
        organization_id: organizationId,
        project_type: projectType,
        is_active: true,
        is_default: true
      },
      include: [
        {
          model: WorkflowState,
          as: 'states',
          order: [['display_order', 'ASC']]
        },
        {
          model: WorkflowTransition,
          as: 'transitions',
          order: [['display_order', 'ASC']],
          include: [
            { model: WorkflowState, as: 'from_state' },
            { model: WorkflowState, as: 'to_state' },
            { model: WorkflowPermission, as: 'permissions' },
            { model: WorkflowCondition, as: 'conditions', order: [['display_order', 'ASC']] },
            { model: WorkflowAction, as: 'actions', order: [['display_order', 'ASC']] }
          ]
        }
      ]
    });

    if (!workflow) {
      throw new AppError('WORKFLOW_NOT_FOUND', '未找到工作流配置', 404);
    }

    const result = workflow.toJSON();
    
    if (cacheClient) {
      try {
        await cacheClient.set(cacheKey, JSON.stringify(result), { EX: CACHE_TTL });
      } catch (e) {}
    }

    return result;
  }

  static async createWorkflowConfig(organizationId, userId, data) {
    const transaction = await sequelize.transaction();

    try {
      const { name, description, project_type = 'default', states, transitions } = data;

      if (states.filter(s => s.is_initial).length !== 1) {
        throw new AppError('INVALID_WORKFLOW', '工作流必须且只能有一个初始状态', 400);
      }

      const workflow = await WorkflowConfig.create({
        organization_id: organizationId,
        name,
        description,
        project_type,
        created_by: userId
      }, { transaction });

      const stateMap = {};
      if (states && states.length > 0) {
        for (const state of states) {
          const created = await WorkflowState.create({
            workflow_config_id: workflow.id,
            state_key: state.state_key,
            state_name: state.state_name,
            state_type: state.state_type || 'normal',
            color: state.color,
            icon: state.icon,
            display_order: state.display_order,
            is_initial: state.is_initial || false,
            is_terminal: state.is_terminal || false
          }, { transaction });
          stateMap[state.state_key] = created.id;
        }
      }

      if (transitions && transitions.length > 0) {
        for (const trans of transitions) {
          const fromStateId = stateMap[trans.from_state_key];
          const toStateId = stateMap[trans.to_state_key];

          if (!fromStateId || !toStateId) {
            throw new AppError('INVALID_TRANSITION', `状态不存在: ${trans.from_state_key} 或 ${trans.to_state_key}`, 400);
          }

          const createdTrans = await WorkflowTransition.create({
            workflow_config_id: workflow.id,
            from_state_id: fromStateId,
            to_state_id: toStateId,
            transition_name: trans.transition_name,
            transition_key: trans.transition_key,
            description: trans.description,
            display_order: trans.display_order
          }, { transaction });

          if (trans.permissions && trans.permissions.length > 0) {
            for (const perm of trans.permissions) {
              await WorkflowPermission.create({
                transition_id: createdTrans.id,
                permission_type: perm.permission_type,
                role: perm.role,
                user_id: perm.user_id,
                field_name: perm.field_name,
                field_value: perm.field_value
              }, { transaction });
            }
          }

          if (trans.conditions && trans.conditions.length > 0) {
            for (const cond of trans.conditions) {
              await WorkflowCondition.create({
                transition_id: createdTrans.id,
                condition_type: cond.condition_type,
                field_name: cond.field_name,
                expected_value: cond.expected_value,
                expression: cond.expression,
                error_message: cond.error_message,
                display_order: cond.display_order
              }, { transaction });
            }
          }

          if (trans.actions && trans.actions.length > 0) {
            for (const action of trans.actions) {
              await WorkflowAction.create({
                transition_id: createdTrans.id,
                action_type: action.action_type,
                action_config: action.action_config,
                display_order: action.display_order
              }, { transaction });
            }
          }
        }
      }

      const version = await WorkflowVersion.create({
        workflow_config_id: workflow.id,
        version_number: 1,
        snapshot: {
          name,
          description,
          states,
          transitions
        },
        created_by: userId,
        is_active: true
      }, { transaction });

      await transaction.commit();

      if (cacheClient) {
        await cacheClient.del(`workflow:${organizationId}:${project_type}`);
      }

      return { workflow, version };
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async getAvailableTransitions(taskId, userId) {
    const task = await Task.findByPk(taskId, {
      include: [
        { model: Task, as: 'subtasks' },
        { model: Task, as: 'parent' },
        { model: TaskDependency, as: 'dependencies', include: [{ model: Task, as: 'depends_on' }] }
      ]
    });

    if (!task) {
      throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
    }

    const projectMember = await ProjectMember.findOne({
      where: { project_id: task.project_id, user_id: userId }
    });

    const user = await User.findByPk(userId);

    const workflow = await this.getWorkflowByProjectType(user.organization_id, 'default');

    const currentStateKey = task.status || 'pending';
    const currentState = workflow.states.find(s => s.state_key === currentStateKey);

    if (!currentState) {
      return { availableTransitions: [], currentState: null };
    }

    const availableTransitions = [];

    for (const transition of workflow.transitions) {
      if (transition.from_state_id !== currentState.id) continue;

      const hasPermission = await this.checkTransitionPermission(
        transition,
        userId,
        user,
        projectMember,
        task
      );

      if (!hasPermission) continue;

      const conditionsResult = await this.checkTransitionConditions(
        transition,
        task,
        userId
      );

      availableTransitions.push({
        id: transition.id,
        transition_key: transition.transition_key,
        transition_name: transition.transition_name,
        from_state: transition.from_state,
        to_state: transition.to_state,
        conditions_passed: conditionsResult.allPassed,
        failed_conditions: conditionsResult.failed
      });
    }

    return {
      currentState: currentState,
      availableTransitions
    };
  }

  static async checkTransitionPermission(transition, userId, user, projectMember, task) {
    if (!transition.permissions || transition.permissions.length === 0) {
      return true;
    }

    for (const permission of transition.permissions) {
      switch (permission.permission_type) {
        case 'role':
          if (permission.role && user.role === permission.role) return true;
          if (permission.role && projectMember?.role === permission.role) return true;
          break;

        case 'user':
          if (permission.user_id === userId) return true;
          break;

        case 'field':
          if (task[permission.field_name] === permission.field_value) return true;
          break;
      }
    }

    return false;
  }

  static async checkTransitionConditions(transition, task, userId) {
    const conditions = transition.conditions || [];
    const passed = [];
    const failed = [];

    for (const condition of conditions) {
      const result = await this.evaluateCondition(condition, task, userId);
      if (result.passed) {
        passed.push(condition);
      } else {
        failed.push({
          ...condition,
          error_message: condition.error_message || result.error_message
        });
      }
    }

    return {
      allPassed: failed.length === 0,
      passed,
      failed
    };
  }

  static async evaluateCondition(condition, task, userId) {
    switch (condition.condition_type) {
      case 'all_subtasks_completed': {
        const subtasks = await Task.findAll({
          where: { parent_id: task.id, deleted_at: null }
        });
        const allCompleted = subtasks.every(st => st.status === 'completed');
        return {
          passed: allCompleted,
          error_message: allCompleted ? null : '存在未完成的子任务'
        };
      }

      case 'field_equals': {
        const value = task[condition.field_name];
        return {
          passed: String(value) === condition.expected_value,
          error_message: `字段 ${condition.field_name} 不等于 ${condition.expected_value}`
        };
      }

      case 'field_greater_than': {
        const value = Number(task[condition.field_name]) || 0;
        const expected = Number(condition.expected_value) || 0;
        return {
          passed: value > expected,
          error_message: `字段 ${condition.field_name} 必须大于 ${expected}`
        };
      }

      case 'field_less_than': {
        const value = Number(task[condition.field_name]) || 0;
        const expected = Number(condition.expected_value) || 0;
        return {
          passed: value < expected,
          error_message: `字段 ${condition.field_name} 必须小于 ${expected}`
        };
      }

      case 'dependency_completed': {
        const dependencies = await TaskDependency.findAll({
          where: { task_id: task.id },
          include: [{ model: Task, as: 'depends_on' }]
        });
        const allCompleted = dependencies.every(dep => dep.depends_on?.status === 'completed');
        return {
          passed: allCompleted,
          error_message: '存在未完成的依赖任务'
        };
      }

      case 'user_in_role': {
        const user = await User.findByPk(userId);
        return {
          passed: user?.role === condition.expected_value,
          error_message: `需要角色: ${condition.expected_value}`
        };
      }

      case 'custom_expression': {
        try {
          const context = { task, userId };
          const func = new Function('context', `return ${condition.expression}`);
          return {
            passed: !!func(context),
            error_message: condition.error_message || '条件表达式不满足'
          };
        } catch (e) {
          return {
            passed: false,
            error_message: '条件表达式执行失败'
          };
        }
      }

      default:
        return { passed: true };
    }
  }

  static async executeTransition(taskId, transitionId, userId, comment = null) {
    const lockKey = `workflow:task:${taskId}`;
    const lock = await this.acquireLock(lockKey);

    if (!lock.lockAcquired) {
      throw new AppError('CONCURRENT_CONFLICT', '检测到并发操作，请稍后重试', 409);
    }

    const transaction = await sequelize.transaction();

    try {
      const task = await Task.findByPk(taskId);
      if (!task) {
        throw new AppError('TASK_NOT_FOUND', '任务不存在', 404);
      }

      const user = await User.findByPk(userId);
      const projectMember = await ProjectMember.findOne({
        where: { project_id: task.project_id, user_id: userId }
      });

      const workflow = await this.getWorkflowByProjectType(user.organization_id, 'default');
      const transition = workflow.transitions.find(t => t.id === transitionId);

      if (!transition) {
        throw new AppError('TRANSITION_NOT_FOUND', '流转规则不存在', 404);
      }

      const hasPermission = await this.checkTransitionPermission(
        transition,
        userId,
        user,
        projectMember,
        task
      );

      if (!hasPermission) {
        throw new AppError('PERMISSION_DENIED', '无权限执行此状态流转', 403);
      }

      const conditionsResult = await this.checkTransitionConditions(transition, task, userId);
      if (!conditionsResult.allPassed) {
        const errorMsg = conditionsResult.failed.map(c => c.error_message).join('; ');
        throw new AppError('CONDITION_FAILED', errorMsg, 400);
      }

      const oldStatus = task.status;
      const toState = transition.to_state;

      task.status = toState.state_key;
      if (toState.state_type === 'end') {
        task.progress = 100;
        task.completed_date = new Date();
      }
      await task.save({ transaction });

      let workflowInstance = await WorkflowInstance.findOne({
        where: { task_id: taskId }
      }, { transaction });

      const fromState = workflow.states.find(s => s.state_key === oldStatus);

      if (!workflowInstance) {
        workflowInstance = await WorkflowInstance.create({
          task_id: taskId,
          workflow_config_id: workflow.id,
          current_state_id: toState.id,
          created_by: userId,
          status: toState.state_type === 'end' ? 'completed' : 'active',
          completed_at: toState.state_type === 'end' ? new Date() : null
        }, { transaction });
      } else {
        workflowInstance.current_state_id = toState.id;
        workflowInstance.status = toState.state_type === 'end' ? 'completed' : 'active';
        workflowInstance.completed_at = toState.state_type === 'end' ? new Date() : null;
        await workflowInstance.save({ transaction });
      }

      await WorkflowInstanceHistory.create({
        workflow_instance_id: workflowInstance.id,
        from_state_id: fromState?.id,
        to_state_id: toState.id,
        transition_id: transitionId,
        triggered_by: userId,
        comment,
        conditions_passed: conditionsResult.passed,
        actions_executed: []
      }, { transaction });

      const executedActions = await this.executeWorkflowActions(
        transition.actions || [],
        task,
        toState,
        user,
        transaction
      );

      await transaction.commit();

      publishTaskEvent({
        type: 'task_status_changed',
        taskId,
        oldStatus,
        newStatus: toState.state_key,
        userId
      });

      publishActivity({
        type: 'task_status_changed',
        projectId: task.project_id,
        userId,
        data: {
          taskId,
          oldStatus,
          newStatus: toState.state_key
        }
      });

      if (task.assignee_id) {
        publishNotification({
          type: 'task_status_changed',
          userId: task.assignee_id,
          title: '任务状态变更',
          content: `任务 "${task.title}" 状态已变更为 ${toState.state_name}`,
          data: {
            taskId,
            oldStatus,
            newStatus: toState.state_key
          }
        });
      }

      return {
        task: task.toJSON(),
        transition,
        fromState,
        toState,
        conditionsPassed: conditionsResult.allPassed,
        actionsExecuted: executedActions
      };
    } catch (error) {
      await transaction.rollback();
      throw error;
    } finally {
      if (lock.release) {
        await lock.release();
      }
    }
  }

  static async executeWorkflowActions(actions, task, toState, user, transaction) {
    const executed = [];

    for (const action of actions) {
      try {
        const result = await this.executeAction(action, task, toState, user, transaction);
        executed.push({
          ...action,
          success: true,
          result
        });
      } catch (error) {
        logger.error('执行工作流动作失败:', error);
        executed.push({
          ...action,
          success: false,
          error: error.message
        });
      }
    }

    return executed;
  }

  static async executeAction(action, task, toState, user, transaction) {
    switch (action.action_type) {
      case 'assign_user': {
        const { user_id } = action.action_config;
        if (user_id) {
          task.assignee_id = user_id;
          await task.save({ transaction });
        }
        return { assignedTo: user_id };
      }

      case 'set_field': {
        const { field_name, field_value } = action.action_config;
        if (field_name) {
          task[field_name] = field_value;
          await task.save({ transaction });
        }
        return { field: field_name, value: field_value };
      }

      case 'send_notification': {
        const { target_user_ids, template } = action.action_config;
        if (target_user_ids && target_user_ids.length > 0) {
          for (const targetId of target_user_ids) {
            publishNotification({
              type: template || 'workflow_transition',
              userId: targetId,
              title: '工作流通知',
              content: `任务 "${task.title}" 状态已变更为 ${toState.state_name}`,
              data: {
                taskId: task.id,
                status: toState.state_key,
                triggeredBy: user.id
              }
            });
          }
        }
        return { notified: target_user_ids };
      }

      case 'set_due_date': {
        const { offset_days } = action.action_config;
        if (offset_days) {
          const newDate = new Date();
          newDate.setDate(newDate.getDate() + offset_days);
          task.due_date = newDate;
          await task.save({ transaction });
        }
        return { offsetDays: offset_days, dueDate: task.due_date };
      }

      case 'set_priority': {
        const { priority } = action.action_config;
        if (priority) {
          task.priority = priority;
          await task.save({ transaction });
        }
        return { priority };
      }

      default:
        return { skipped: true };
    }
  }

  static async listWorkflowConfigs(organizationId, options = {}) {
    const { page = 1, limit = 10, is_active } = options;
    const offset = (page - 1) * limit;

    const where = { organization_id: organizationId };
    if (is_active !== undefined) where.is_active = is_active;

    const { count, rows } = await WorkflowConfig.findAndCountAll({
      where,
      order: [['created_at', 'DESC']],
      limit,
      offset
    });

    return {
      workflows: rows,
      pagination: {
        page,
        limit,
        total: count,
        pages: Math.ceil(count / limit)
      }
    };
  }

  static async getWorkflowConfigDetail(workflowId, organizationId) {
    const workflow = await WorkflowConfig.findOne({
      where: { id: workflowId, organization_id: organizationId },
      include: [
        { model: WorkflowState, as: 'states', order: [['display_order', 'ASC']] },
        {
          model: WorkflowTransition,
          as: 'transitions',
          order: [['display_order', 'ASC']],
          include: [
            { model: WorkflowState, as: 'from_state' },
            { model: WorkflowState, as: 'to_state' },
            { model: WorkflowPermission, as: 'permissions' },
            { model: WorkflowCondition, as: 'conditions' },
            { model: WorkflowAction, as: 'actions' }
          ]
        },
        { model: WorkflowVersion, as: 'versions', order: [['version_number', 'DESC']] }
      ]
    });

    if (!workflow) {
      throw new AppError('WORKFLOW_NOT_FOUND', '工作流配置不存在', 404);
    }

    return workflow;
  }

  static async updateWorkflowConfig(workflowId, organizationId, userId, data) {
    const workflow = await WorkflowConfig.findOne({
      where: { id: workflowId, organization_id: organizationId }
    });

    if (!workflow) {
      throw new AppError('WORKFLOW_NOT_FOUND', '工作流配置不存在', 404);
    }

    if (workflow.is_system) {
      throw new AppError('SYSTEM_WORKFLOW', '系统工作流不可修改', 403);
    }

    const transaction = await sequelize.transaction();

    try {
      const currentVersion = await WorkflowVersion.findOne({
        where: { workflow_config_id: workflowId, is_active: true }
      }, { transaction });

      const newVersionNumber = (currentVersion?.version_number || 0) + 1;

      await WorkflowVersion.create({
        workflow_config_id: workflowId,
        version_number: newVersionNumber,
        snapshot: {
          name: workflow.name,
          description: workflow.description,
          project_type: workflow.project_type
        },
        change_description: data.change_description || '更新工作流配置',
        created_by: userId,
        is_active: true
      }, { transaction });

      if (currentVersion) {
        currentVersion.is_active = false;
        await currentVersion.save({ transaction });
      }

      if (data.name) workflow.name = data.name;
      if (data.description !== undefined) workflow.description = data.description;
      if (data.is_active !== undefined) workflow.is_active = data.is_active;
      await workflow.save({ transaction });

      await transaction.commit();

      if (cacheClient) {
        await cacheClient.del(`workflow:${organizationId}:${workflow.project_type}`);
      }

      return workflow;
    } catch (error) {
      await transaction.rollback();
      throw error;
    }
  }

  static async deleteWorkflowConfig(workflowId, organizationId) {
    const workflow = await WorkflowConfig.findOne({
      where: { id: workflowId, organization_id: organizationId }
    });

    if (!workflow) {
      throw new AppError('WORKFLOW_NOT_FOUND', '工作流配置不存在', 404);
    }

    if (workflow.is_default) {
      throw new AppError('DEFAULT_WORKFLOW', '默认工作流不可删除', 403);
    }

    await workflow.destroy();

    if (cacheClient) {
      await cacheClient.del(`workflow:${organizationId}:${workflow.project_type}`);
    }

    return { success: true };
  }
}

module.exports = WorkflowService;
