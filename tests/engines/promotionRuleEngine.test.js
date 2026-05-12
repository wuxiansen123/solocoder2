const { expect } = require('chai');
const PromotionRuleEngine = require('../../src/engines/promotionRuleEngine');

describe('PromotionRuleEngine - 促销规则引擎测试', () => {
  let engine;

  beforeEach(() => {
    engine = new PromotionRuleEngine({ defaultCombination: 'AND' });
  });

  describe('规则匹配 - 单条件', () => {
    it('应该通过新用户规则', () => {
      const rules = [
        {
          id: 'rule-1',
          rule_type: 'new_user_only',
          rule_config: {},
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-new', {
        userSubscriptions: []
      });

      expect(result.finalResult).to.be.true;
      expect(result.passCount).to.equal(1);
      expect(result.matchedRules).to.include('rule-1');
    });

    it('应该拒绝非新用户通过新用户规则', () => {
      const rules = [
        {
          id: 'rule-1',
          rule_type: 'new_user_only',
          rule_config: {},
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-old', {
        userSubscriptions: [{ id: 'sub-1', status: 'active' }]
      });

      expect(result.finalResult).to.be.false;
      expect(result.failCount).to.equal(1);
    });

    it('应该通过等级限定规则', () => {
      const rules = [
        {
          id: 'rule-1',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro', 'enterprise'] },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-pro', {
        userTier: 'pro'
      });

      expect(result.finalResult).to.be.true;
      expect(result.matchedRules).to.include('rule-1');
    });

    it('应该拒绝不在允许等级的用户', () => {
      const rules = [
        {
          id: 'rule-1',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro', 'enterprise'] },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-free', {
        userTier: 'free'
      });

      expect(result.finalResult).to.be.false;
    });
  });

  describe('规则匹配 - AND 组合', () => {
    it('应该在所有规则通过时通过', () => {
      const rules = [
        {
          id: 'rule-new',
          rule_type: 'new_user_only',
          rule_config: {},
          rule_order: 1,
          priority: 10,
          is_negative: false
        },
        {
          id: 'rule-tier',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['free', 'pro'] },
          rule_order: 2,
          priority: 20,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-new', {
        ruleCombination: 'AND',
        userSubscriptions: [],
        userTier: 'free'
      });

      expect(result.finalResult).to.be.true;
      expect(result.passCount).to.equal(2);
      expect(result.matchedRules).to.deep.equal(['rule-new', 'rule-tier']);
    });

    it('应该在任一规则失败时失败', () => {
      const rules = [
        {
          id: 'rule-new',
          rule_type: 'new_user_only',
          rule_config: {},
          rule_order: 1,
          priority: 10,
          is_negative: false
        },
        {
          id: 'rule-tier',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro'] },
          rule_order: 2,
          priority: 20,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-new', {
        ruleCombination: 'AND',
        userSubscriptions: [],
        userTier: 'enterprise'
      });

      expect(result.finalResult).to.be.false;
      expect(result.passCount).to.equal(1);
      expect(result.failCount).to.equal(1);
    });
  });

  describe('规则匹配 - OR 组合', () => {
    it('应该在任一规则通过时通过', () => {
      const rules = [
        {
          id: 'rule-new',
          rule_type: 'new_user_only',
          rule_config: {},
          rule_order: 1,
          priority: 10,
          is_negative: false
        },
        {
          id: 'rule-tier',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro'] },
          rule_order: 2,
          priority: 20,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-old-pro', {
        ruleCombination: 'OR',
        userSubscriptions: [{ id: 'sub-1', status: 'active' }],
        userTier: 'pro'
      });

      expect(result.finalResult).to.be.true;
      expect(result.matchedRules).to.include('rule-tier');
    });

    it('应该在所有规则失败时失败', () => {
      const rules = [
        {
          id: 'rule-new',
          rule_type: 'new_user_only',
          rule_config: {},
          rule_order: 1,
          priority: 10,
          is_negative: false
        },
        {
          id: 'rule-tier',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro'] },
          rule_order: 2,
          priority: 20,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-old-enterprise', {
        ruleCombination: 'OR',
        userSubscriptions: [{ id: 'sub-1', status: 'active' }],
        userTier: 'enterprise'
      });

      expect(result.finalResult).to.be.false;
      expect(result.passCount).to.equal(0);
      expect(result.failCount).to.equal(2);
    });
  });

  describe('优先级判定', () => {
    it('应该正确识别高优先级规则', () => {
      const rules = [
        {
          id: 'rule-low',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro'] },
          priority: 10,
          is_negative: false
        },
        {
          id: 'rule-high',
          rule_type: 'subscription_count',
          rule_config: { minCount: 1, maxCount: 10 },
          priority: 50,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-pro', {
        userTier: 'pro',
        subscriptionCount: 3
      });

      expect(result.topPriorityRule).to.exist;
      expect(result.topPriorityRule.id).to.equal('rule-high');
    });
  });

  describe('否定规则', () => {
    it('应该排除匹配否定规则的用户', () => {
      const rules = [
        {
          id: 'rule-neg',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['enterprise'] },
          priority: 10,
          is_negative: true
        }
      ];

      const result = engine.evaluateRules(rules, 'user-enterprise', {
        userTier: 'enterprise'
      });

      expect(result.finalResult).to.be.false;
    });
  });

  describe('订阅次数规则', () => {
    it('应该在订阅次数范围内时通过', () => {
      const rules = [
        {
          id: 'rule-count',
          rule_type: 'subscription_count',
          rule_config: { minCount: 2, maxCount: 5 },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-multi', {
        subscriptionCount: 3
      });

      expect(result.finalResult).to.be.true;
    });

    it('应该在订阅次数超出范围时失败', () => {
      const rules = [
        {
          id: 'rule-count',
          rule_type: 'subscription_count',
          rule_config: { minCount: 2, maxCount: 5 },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-single', {
        subscriptionCount: 1
      });

      expect(result.finalResult).to.be.false;
    });
  });

  describe('日期范围规则', () => {
    it('应该在日期范围内时通过', () => {
      const rules = [
        {
          id: 'rule-date',
          rule_type: 'date_range',
          rule_config: {
            startDate: '2024-01-01',
            endDate: '2024-12-31'
          },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-any', {
        currentDate: '2024-06-15'
      });

      expect(result.finalResult).to.be.true;
    });

    it('应该在日期范围外时失败', () => {
      const rules = [
        {
          id: 'rule-date',
          rule_type: 'date_range',
          rule_config: {
            startDate: '2024-01-01',
            endDate: '2024-12-31'
          },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-any', {
        currentDate: '2023-12-31'
      });

      expect(result.finalResult).to.be.false;
    });
  });

  describe('首次购买规则', () => {
    it('应该在从未参与过时通过', () => {
      const rules = [
        {
          id: 'rule-first',
          rule_type: 'first_purchase',
          rule_config: {},
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-first', {
        promotionId: 'promo-1',
        pastParticipations: []
      });

      expect(result.finalResult).to.be.true;
    });

    it('应该在已参与过时失败', () => {
      const rules = [
        {
          id: 'rule-first',
          rule_type: 'first_purchase',
          rule_config: {},
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-repeat', {
        promotionId: 'promo-1',
        pastParticipations: [
          { user_id: 'user-repeat', promotion_id: 'promo-1' }
        ]
      });

      expect(result.finalResult).to.be.false;
    });
  });

  describe('评估详情', () => {
    it('应该返回每条规则的评估详情', () => {
      const rules = [
        {
          id: 'rule-1',
          rule_type: 'tier_restricted',
          rule_config: { allowedTiers: ['pro'] },
          priority: 10,
          is_negative: false
        }
      ];

      const result = engine.evaluateRules(rules, 'user-pro', {
        userTier: 'pro'
      });

      expect(result.evaluations).to.be.an('array');
      expect(result.evaluations.length).to.equal(1);
      expect(result.evaluations[0].ruleId).to.equal('rule-1');
      expect(result.evaluations[0].passed).to.be.true;
      expect(result.evaluations[0].durationMs).to.be.a('number');
    });
  });

  describe('缓存键生成', () => {
    it('应该生成相同条件的相同缓存键', () => {
      const key1 = engine.generateCacheKey('user-1', 'promo-1');
      const key2 = engine.generateCacheKey('user-1', 'promo-1');

      expect(key1).to.equal(key2);
    });

    it('应该生成不同条件的不同缓存键', () => {
      const key1 = engine.generateCacheKey('user-1', 'promo-1');
      const key2 = engine.generateCacheKey('user-2', 'promo-1');

      expect(key1).to.not.equal(key2);
    });
  });
});
