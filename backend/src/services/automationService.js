const { Op } = require('sequelize');
const {
  AutomationRule,
  RuleExecutionLog,
  Card,
  BoardColumn,
  Tag,
  CardTag,
  User,
} = require('../models');
const logger = require('../utils/logger');
const { cacheService, CACHE_KEYS, CACHE_TTL } = require('./cacheService');

const SUPPORTED_TRIGGER_TYPES = [
  'card_created',
  'card_moved',
  'card_due',
  'card_updated',
  'member_added',
];

const SUPPORTED_CONDITION_TYPES = [
  'card_has_tag',
  'card_no_tag',
  'card_priority_is',
  'card_priority_is_not',
  'card_assignee_is',
  'card_assignee_is_not',
  'card_moved_from',
  'card_moved_to',
  'card_title_contains',
  'card_description_contains',
];

const SUPPORTED_ACTION_TYPES = [
  'move_card',
  'assign_to',
  'add_tag',
  'remove_tag',
  'set_priority',
  'set_due_date',
  'send_notification',
];

const CONDITION_COST = {
  card_has_tag: 1,
  card_no_tag: 1,
  card_priority_is: 1,
  card_priority_is_not: 1,
  card_moved_from: 1,
  card_moved_to: 1,
  card_assignee_is: 2,
  card_assignee_is_not: 2,
  card_title_contains: 3,
  card_description_contains: 3,
};

const MAX_RECURSION_DEPTH = 3;

class AutomationService {
  constructor() {
    this.rulesByTrigger = new Map();
    this.rulesCacheLoaded = false;
  }

  async loadRulesIntoMemory() {
    try {
      const enabledRules = await AutomationRule.findAll({
        where: { isEnabled: true, deletedAt: null },
        order: [['priority', 'ASC']],
      });

      this.rulesByTrigger.clear();

      for (const triggerType of SUPPORTED_TRIGGER_TYPES) {
        this.rulesByTrigger.set(triggerType, []);
      }

      for (const rule of enabledRules) {
        const rules = this.rulesByTrigger.get(rule.triggerType) || [];
        rules.push(rule);
        this.rulesByTrigger.set(rule.triggerType, rules);
      }

      this.rulesCacheLoaded = true;
      logger.info(`Loaded ${enabledRules.length} enabled rules into memory cache`);
    } catch (err) {
      logger.error('Failed to load rules into memory:', err);
    }
  }

  async getRulesByEventType(triggerType) {
    if (!this.rulesCacheLoaded) {
      await this.loadRulesIntoMemory();
    }

    return this.rulesByTrigger.get(triggerType) || [];
  }

  async getRulesByScope(teamId, boardId) {
    const cacheKey = boardId 
      ? CACHE_KEYS.BOARD_RULES(boardId) 
      : CACHE_KEYS.TEAM_RULES(teamId);

    return cacheService.getOrSet(cacheKey, async () => {
      const whereClause = {
        isEnabled: true,
        deletedAt: null,
      };

      if (boardId) {
        whereClause[Op.or] = [
          { boardId },
          { teamId, boardId: null },
        ];
      } else {
        whereClause.teamId = teamId;
        whereClause.boardId = null;
      }

      const rules = await AutomationRule.findAll({
        where: whereClause,
        order: [['priority', 'ASC']],
      });

      return rules;
    }, CACHE_TTL.BOARD_RULES);
  }

  async createRule(userId, data) {
    const {
      teamId,
      boardId,
      name,
      description,
      isEnabled = true,
      priority = 50,
      triggerType,
      triggerConfig = {},
      conditions = [],
      actions = [],
    } = data;

    if (!teamId && !boardId) {
      throw new Error('必须指定团队或看板');
    }

    if (!SUPPORTED_TRIGGER_TYPES.includes(triggerType)) {
      throw new Error(`不支持的触发类型: ${triggerType}`);
    }

    for (const condition of conditions) {
      if (!SUPPORTED_CONDITION_TYPES.includes(condition.type)) {
        throw new Error(`不支持的条件类型: ${condition.type}`);
      }
    }

    for (const action of actions) {
      if (!SUPPORTED_ACTION_TYPES.includes(action.type)) {
        throw new Error(`不支持的动作类型: ${action.type}`);
      }
    }

    const rule = await AutomationRule.create({
      teamId,
      boardId,
      name,
      description,
      isEnabled,
      priority,
      triggerType,
      triggerConfig,
      conditions,
      actions,
      createdBy: userId,
    });

    await this.loadRulesIntoMemory();
    if (boardId) {
      await cacheService.invalidateBoardCache(boardId);
    }
    if (teamId) {
      await cacheService.invalidateTeamCache(teamId);
    }

    return rule;
  }

  async updateRule(ruleId, userId, data) {
    const rule = await AutomationRule.findByPk(ruleId);
    if (!rule) {
      throw new Error('规则不存在');
    }

    const updateData = {};

    if (data.name !== undefined) updateData.name = data.name;
    if (data.description !== undefined) updateData.description = data.description;
    if (data.isEnabled !== undefined) updateData.isEnabled = data.isEnabled;
    if (data.priority !== undefined) updateData.priority = data.priority;
    if (data.conditions !== undefined) updateData.conditions = data.conditions;
    if (data.actions !== undefined) updateData.actions = data.actions;

    await rule.update(updateData);

    await this.loadRulesIntoMemory();
    if (rule.boardId) {
      await cacheService.invalidateBoardCache(rule.boardId);
    }
    if (rule.teamId) {
      await cacheService.invalidateTeamCache(rule.teamId);
    }

    return rule;
  }

  async deleteRule(ruleId) {
    const rule = await AutomationRule.findByPk(ruleId);
    if (!rule) {
      throw new Error('规则不存在');
    }

    await rule.destroy();

    await this.loadRulesIntoMemory();
    if (rule.boardId) {
      await cacheService.invalidateBoardCache(rule.boardId);
    }
    if (rule.teamId) {
      await cacheService.invalidateTeamCache(rule.teamId);
    }

    return true;
  }

  sortConditionsByCost(conditions) {
    return [...conditions].sort((a, b) => {
      const costA = CONDITION_COST[a.type] || 100;
      const costB = CONDITION_COST[b.type] || 100;
      return costA - costB;
    });
  }

  async evaluateConditions(card, conditions, context = {}) {
    if (!conditions || conditions.length === 0) {
      return { matched: true, matchedConditions: [] };
    }

    const sortedConditions = this.sortConditionsByCost(conditions);
    const matchedConditions = [];

    for (const condition of sortedConditions) {
      const isMatched = await this.evaluateSingleCondition(card, condition, context);
      
      if (isMatched) {
        matchedConditions.push(condition);
      } else {
        return { matched: false, matchedConditions };
      }
    }

    return { matched: true, matchedConditions };
  }

  async evaluateSingleCondition(card, condition, context) {
    const { type, value } = condition;
    const values = value ? value.split(',').map((v) => v.trim()) : [];

    switch (type) {
      case 'card_has_tag':
        return card.tags && card.tags.some((t) => values.includes(t.id));

      case 'card_no_tag':
        return !card.tags || !card.tags.some((t) => values.includes(t.id));

      case 'card_priority_is':
        return values.includes(card.priority);

      case 'card_priority_is_not':
        return !values.includes(card.priority);

      case 'card_assignee_is':
        return values.includes(card.assigneeId || '');

      case 'card_assignee_is_not':
        return !values.includes(card.assigneeId || '');

      case 'card_moved_from':
        return context.oldColumnId && values.includes(context.oldColumnId);

      case 'card_moved_to':
        return values.includes(card.columnId);

      case 'card_title_contains':
        return card.title && values.some((v) => 
          card.title.toLowerCase().includes(v.toLowerCase())
        );

      case 'card_description_contains':
        return card.description && values.some((v) => 
          card.description.toLowerCase().includes(v.toLowerCase())
        );

      default:
        return true;
    }
  }

  async executeRule(rule, card, context = {}, depth = 0) {
    const startTime = Date.now();
    const executionStart = Date.now();

    if (depth >= MAX_RECURSION_DEPTH) {
      logger.warn(`Rule execution depth limit reached: rule=${rule.id}, depth=${depth}`);
      await RuleExecutionLog.create({
        ruleId: rule.id,
        triggerEvent: rule.triggerType,
        targetType: 'card',
        targetId: card.id,
        status: 'skipped',
        errorMessage: `递归深度超限: ${depth}/${MAX_RECURSION_DEPTH}`,
        executionTimeMs: Date.now() - startTime,
      });
      return;
    }

    logger.info(`[RuleEngine] Executing rule: ${rule.name} (depth=${depth})`);

    const { matched, matchedConditions } = await this.evaluateConditions(card, rule.conditions, context);

    if (!matched) {
      logger.debug(`Rule ${rule.id} conditions not matched, skipping`);
      return;
    }

    const executedActions = [];

    try {
      for (const action of rule.actions) {
        const actionStart = Date.now();
        await this.executeAction(action, card, rule, depth + 1);
        executedActions.push({
          type: action.type,
          config: action.config,
          executionTimeMs: Date.now() - actionStart,
        });
      }

      await RuleExecutionLog.create({
        ruleId: rule.id,
        triggerEvent: rule.triggerType,
        targetType: 'card',
        targetId: card.id,
        matchedConditions,
        executedActions,
        status: 'success',
        executionTimeMs: Date.now() - executionStart,
      });

      logger.info(`[RuleEngine] Rule ${rule.id} executed successfully in ${Date.now() - executionStart}ms`);
    } catch (err) {
      logger.error(`[RuleEngine] Rule execution failed: ${err.message}`);
      await RuleExecutionLog.create({
        ruleId: rule.id,
        triggerEvent: rule.triggerType,
        targetType: 'card',
        targetId: card.id,
        matchedConditions,
        executedActions,
        status: 'failed',
        errorMessage: err.message,
        executionTimeMs: Date.now() - executionStart,
      });
      throw err;
    }
  }

  async executeAction(action, card, rule, depth) {
    const { type, config } = action;

    switch (type) {
      case 'move_card':
        return this.actionMoveCard(card, config);

      case 'assign_to':
        return this.actionAssignTo(card, config);

      case 'add_tag':
        return this.actionAddTag(card, config);

      case 'remove_tag':
        return this.actionRemoveTag(card, config);

      case 'set_priority':
        return this.actionSetPriority(card, config);

      case 'set_due_date':
        return this.actionSetDueDate(card, config);

      case 'send_notification':
        return this.actionSendNotification(card, config, rule);

      default:
        logger.warn(`Unknown action type: ${type}`);
    }
  }

  async actionMoveCard(card, config) {
    const { columnName, columnId } = config;
    let targetColumnId = columnId;

    if (!targetColumnId && columnName) {
      const column = await BoardColumn.findOne({
        where: { boardId: card.boardId, name: columnName },
      });
      if (column) {
        targetColumnId = column.id;
      }
    }

    if (!targetColumnId) {
      throw new Error('未找到目标列');
    }

    const maxPosition = await Card.max('position', {
      where: { columnId: targetColumnId },
    });

    await card.update({
      columnId: targetColumnId,
      position: (maxPosition || 0) + 1,
    });
  }

  async actionAssignTo(card, config) {
    const { userId, email } = config;
    let targetUserId = userId;

    if (!targetUserId && email) {
      const user = await User.findOne({ where: { email } });
      if (user) {
        targetUserId = user.id;
      }
    }

    await card.update({ assigneeId: targetUserId });
  }

  async actionAddTag(card, config) {
    const { tagIds, tagNames } = config;
    const idsToAdd = tagIds || [];

    if (tagNames && tagNames.length > 0) {
      const existingTags = await Tag.findAll({
        where: { boardId: card.boardId, name: { [Op.in]: tagNames } },
      });
      idsToAdd.push(...existingTags.map((t) => t.id));
    }

    for (const tagId of idsToAdd) {
      const existing = await CardTag.findOne({
        where: { cardId: card.id, tagId },
      });
      if (!existing) {
        await CardTag.create({ cardId: card.id, tagId });
      }
    }
  }

  async actionRemoveTag(card, config) {
    const { tagIds } = config;
    if (tagIds && tagIds.length > 0) {
      await CardTag.destroy({
        where: { cardId: card.id, tagId: { [Op.in]: tagIds } },
      });
    }
  }

  async actionSetPriority(card, config) {
    const { priority } = config;
    if (priority) {
      await card.update({ priority });
    }
  }

  async actionSetDueDate(card, config) {
    const { dueDate, offsetDays } = config;
    let newDueDate = dueDate;

    if (!newDueDate && offsetDays) {
      const baseDate = card.dueDate ? new Date(card.dueDate) : new Date();
      baseDate.setDate(baseDate.getDate() + offsetDays);
      newDueDate = baseDate.toISOString();
    }

    await card.update({ dueDate: newDueDate || null });
  }

  async actionSendNotification(card, config, rule) {
    const { recipients, message } = config;
    logger.info(`[RuleEngine] Sending notification: rule=${rule.name}, recipients=${recipients?.join(', ')}`);
  }

  async getRuleExecutionLogs(ruleId, options = {}) {
    const { limit = 50, offset = 0 } = options;

    return RuleExecutionLog.findAll({
      where: { ruleId },
      order: [['executedAt', 'DESC']],
      limit,
      offset,
    });
  }
}

module.exports = new AutomationService();
