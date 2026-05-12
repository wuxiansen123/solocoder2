const moment = require('moment');
const crypto = require('crypto');

class PromotionRuleEngine {
  constructor(options = {}) {
    this.defaultCombination = options.defaultCombination || 'AND';
    this.ruleEvaluators = this.initRuleEvaluators();
  }

  initRuleEvaluators() {
    return {
      new_user_only: this.evaluateNewUserOnly.bind(this),
      tier_restricted: this.evaluateTierRestricted.bind(this),
      plan_restricted: this.evaluatePlanRestricted.bind(this),
      subscription_count: this.evaluateSubscriptionCount.bind(this),
      first_purchase: this.evaluateFirstPurchase.bind(this),
      date_range: this.evaluateDateRange.bind(this),
      custom_condition: this.evaluateCustomCondition.bind(this)
    };
  }

  evaluateRules(rules, userId, options = {}) {
    const startTime = Date.now();
    const combination = options.ruleCombination || this.defaultCombination;

    const result = {
      matchedRules: [],
      failedRules: [],
      passCount: 0,
      failCount: 0,
      finalResult: false,
      topPriorityRule: null,
      combination,
      evaluations: [],
      durationMs: 0
    };

    const sortedRules = [...rules].sort((a, b) => (b.priority || 0) - (a.priority || 0));

    for (const rule of sortedRules) {
      const evaluator = this.ruleEvaluators[rule.rule_type];
      
      if (!evaluator) {
        result.evaluations.push({
          ruleId: rule.id,
          ruleType: rule.rule_type,
          passed: false,
          reason: 'unknown_rule_type',
          durationMs: 0
        });
        continue;
      }

      const evalStart = Date.now();
      
      try {
        const evalResult = evaluator(rule, userId, options);
        const evalDuration = Date.now() - evalStart;

        const effectivePassed = rule.is_negative ? !evalResult.passed : evalResult.passed;

        result.evaluations.push({
          ruleId: rule.id,
          ruleType: rule.rule_type,
          priority: rule.priority || 0,
          isNegative: !!rule.is_negative,
          passed: effectivePassed,
          reason: evalResult.reason,
          details: evalResult.details,
          durationMs: evalDuration
        });

        if (effectivePassed) {
          result.matchedRules.push(rule.id);
          result.passCount++;
          
          if (!result.topPriorityRule || (rule.priority || 0) > (result.topPriorityRule.priority || 0)) {
            result.topPriorityRule = rule;
          }
        } else {
          result.failedRules.push(rule.id);
          result.failCount++;
        }

        if (combination === 'OR' && effectivePassed) {
          break;
        }
      } catch (error) {
        result.evaluations.push({
          ruleId: rule.id,
          ruleType: rule.rule_type,
          passed: false,
          reason: 'evaluation_error',
          error: error.message,
          durationMs: Date.now() - evalStart
        });
        result.failedRules.push(rule.id);
        result.failCount++;
      }
    }

    if (combination === 'AND') {
      result.finalResult = result.passCount > 0 && result.failCount === 0;
    } else {
      result.finalResult = result.passCount > 0;
    }

    result.durationMs = Date.now() - startTime;
    result.evaluationId = crypto.randomUUID();
    result.timestamp = moment().toISOString();

    return result;
  }

  evaluateNewUserOnly(rule, userId, options) {
    const subscriptions = options.userSubscriptions || [];
    const activeSubscriptions = subscriptions.filter(s => s.status === 'active');

    if (activeSubscriptions.length === 0) {
      return {
        passed: true,
        reason: 'new_user',
        details: { subscriptionCount: 0, activeCount: 0 }
      };
    }

    return {
      passed: false,
      reason: 'not_new_user',
      details: { subscriptionCount: subscriptions.length, activeCount: activeSubscriptions.length }
    };
  }

  evaluateTierRestricted(rule, userId, options) {
    const allowedTiers = rule.rule_config?.allowedTiers || [];
    const userTier = options.userTier;

    if (!userTier) {
      return {
        passed: false,
        reason: 'tier_not_found',
        details: { allowedTiers, userTier: null }
      };
    }

    if (allowedTiers.includes(userTier)) {
      return {
        passed: true,
        reason: 'tier_allowed',
        details: { allowedTiers, userTier }
      };
    }

    return {
      passed: false,
      reason: 'tier_not_allowed',
      details: { allowedTiers, userTier }
    };
  }

  evaluatePlanRestricted(rule, userId, options) {
    const allowedPlans = rule.rule_config?.allowedPlans || [];
    const userSubscriptions = options.userSubscriptions || [];

    const userPlanIds = userSubscriptions
      .filter(s => s.status === 'active')
      .map(s => s.plan_id || s.planId);

    const matchedPlans = allowedPlans.filter(p => userPlanIds.includes(p));

    if (matchedPlans.length > 0) {
      return {
        passed: true,
        reason: 'plan_allowed',
        details: { allowedPlans, userPlans: userPlanIds, matchedPlans }
      };
    }

    return {
      passed: false,
      reason: 'plan_not_allowed',
      details: { allowedPlans, userPlans: userPlanIds, matchedPlans: [] }
    };
  }

  evaluateSubscriptionCount(rule, userId, options) {
    const minCount = rule.rule_config?.minCount || 0;
    const maxCount = rule.rule_config?.maxCount || Infinity;
    const subscriptionCount = options.subscriptionCount || 
      (options.userSubscriptions || []).length;

    if (subscriptionCount >= minCount && subscriptionCount <= maxCount) {
      return {
        passed: true,
        reason: 'count_within_range',
        details: { subscriptionCount, minCount, maxCount }
      };
    }

    return {
      passed: false,
      reason: 'count_out_of_range',
      details: { subscriptionCount, minCount, maxCount }
    };
  }

  evaluateFirstPurchase(rule, userId, options) {
    const pastParticipations = options.pastParticipations || [];
    const promotionId = options.promotionId;

    const userParticipations = pastParticipations.filter(p => 
      p.user_id === userId && (!promotionId || p.promotion_id === promotionId)
    );

    if (userParticipations.length === 0) {
      return {
        passed: true,
        reason: 'first_purchase',
        details: { participationCount: 0 }
      };
    }

    return {
      passed: false,
      reason: 'not_first_purchase',
      details: { participationCount: userParticipations.length }
    };
  }

  evaluateDateRange(rule, userId, options) {
    const startDate = rule.rule_config?.startDate ? moment(rule.rule_config.startDate) : null;
    const endDate = rule.rule_config?.endDate ? moment(rule.rule_config.endDate) : null;
    const currentDate = options.currentDate ? moment(options.currentDate) : moment();

    const isAfterStart = !startDate || currentDate.isSameOrAfter(startDate, 'day');
    const isBeforeEnd = !endDate || currentDate.isSameOrBefore(endDate, 'day');

    if (isAfterStart && isBeforeEnd) {
      return {
        passed: true,
        reason: 'within_date_range',
        details: {
          startDate: startDate?.format('YYYY-MM-DD'),
          endDate: endDate?.format('YYYY-MM-DD'),
          currentDate: currentDate.format('YYYY-MM-DD')
        }
      };
    }

    return {
      passed: false,
      reason: 'outside_date_range',
      details: {
        startDate: startDate?.format('YYYY-MM-DD'),
        endDate: endDate?.format('YYYY-MM-DD'),
        currentDate: currentDate.format('YYYY-MM-DD'),
        isAfterStart,
        isBeforeEnd
      }
    };
  }

  evaluateCustomCondition(rule, userId, options) {
    const condition = rule.rule_config?.condition;
    const context = options.customContext || {};

    if (!condition) {
      return {
        passed: false,
        reason: 'no_condition_defined'
      };
    }

    try {
      const conditionFn = new Function('user', 'context', `return ${condition};`);
      const result = conditionFn({ id: userId, tier: options.userTier }, context);

      return {
        passed: !!result,
        reason: result ? 'custom_condition_met' : 'custom_condition_not_met',
        details: { condition, context: Object.keys(context) }
      };
    } catch (error) {
      return {
        passed: false,
        reason: 'condition_evaluation_error',
        error: error.message
      };
    }
  }

  generateCacheKey(userId, promotionId, additional = {}) {
    const parts = [
      'promotion_rules',
      userId,
      promotionId,
      JSON.stringify(additional)
    ];
    return crypto.createHash('md5').update(parts.join(':')).digest('hex');
  }

  precomputeForUser(user, options = {}) {
    const result = {
      userId: user.id,
      computedAt: moment().toISOString(),
      ttl: 300,
      eligiblePromotions: [],
      applicableDiscounts: [],
      userContext: {
        tier: user.tier,
        subscriptionCount: (user.subscriptions || []).length,
        activeSubscriptionCount: (user.subscriptions || []).filter(s => s.status === 'active').length
      }
    };

    return result;
  }

  static createEvaluationLog(input, output, durationMs) {
    return {
      id: crypto.randomUUID(),
      timestamp: moment().toISOString(),
      durationMs,
      input: JSON.stringify(input),
      output: JSON.stringify(output),
      hash: crypto.createHash('sha256').update(JSON.stringify(output)).digest('hex')
    };
  }
}

const instance = new PromotionRuleEngine();

module.exports = PromotionRuleEngine;
module.exports.default = instance;
