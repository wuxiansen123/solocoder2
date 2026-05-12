const goldenCases = [
  {
    id: 'PR-001',
    name: '单条件规则 - 新用户专享',
    description: '用户没有订阅，新用户规则应该通过',
    user: {
      id: 'user-new',
      subscriptions: [],
      tier: 'free'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'new_user_only',
        rule_config: {},
        priority: 10,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-1'],
      finalResult: true,
      passCount: 1,
      failCount: 0
    }
  },
  {
    id: 'PR-002',
    name: '单条件规则 - 非新用户被拒绝',
    description: '用户有订阅，新用户规则应该失败',
    user: {
      id: 'user-old',
      subscriptions: [{ id: 'sub-1', status: 'active' }],
      tier: 'pro'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'new_user_only',
        rule_config: {},
        priority: 10,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: [],
      finalResult: false,
      passCount: 0,
      failCount: 1
    }
  },
  {
    id: 'PR-003',
    name: '等级限定规则 - 专业版用户通过',
    description: '用户等级在允许列表中',
    user: {
      id: 'user-pro',
      subscriptions: [{ id: 'sub-1', status: 'active' }],
      tier: 'pro'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['pro', 'enterprise'] },
        priority: 10,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-1'],
      finalResult: true,
      passCount: 1,
      failCount: 0
    }
  },
  {
    id: 'PR-004',
    name: '多条件 AND 组合 - 新用户 + 等级限定',
    description: '同时满足新用户和等级限制（AND逻辑）',
    user: {
      id: 'user-new-free',
      subscriptions: [],
      tier: 'free'
    },
    promotion: {
      id: 'promo-and',
      rule_combination: 'AND'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'new_user_only',
        rule_config: {},
        rule_order: 1,
        priority: 10,
        is_negative: false
      },
      {
        id: 'rule-2',
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['free', 'pro'] },
        rule_order: 2,
        priority: 20,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-1', 'rule-2'],
      finalResult: true,
      passCount: 2,
      failCount: 0
    }
  },
  {
    id: 'PR-005',
    name: '多条件 AND 组合 - 一个不匹配则失败',
    description: 'AND逻辑：新用户条件通过，但等级不匹配',
    user: {
      id: 'user-new-enterprise',
      subscriptions: [],
      tier: 'enterprise'
    },
    promotion: {
      id: 'promo-and-fail',
      rule_combination: 'AND'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'new_user_only',
        rule_config: {},
        rule_order: 1,
        priority: 10,
        is_negative: false
      },
      {
        id: 'rule-2',
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['free', 'pro'] },
        rule_order: 2,
        priority: 20,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-1'],
      finalResult: false,
      passCount: 1,
      failCount: 1
    }
  },
  {
    id: 'PR-006',
    name: '多条件 OR 组合 - 任一通过即成功',
    description: 'OR逻辑：新用户条件不通过，但等级匹配',
    user: {
      id: 'user-old-pro',
      subscriptions: [{ id: 'sub-1', status: 'active' }],
      tier: 'pro'
    },
    promotion: {
      id: 'promo-or',
      rule_combination: 'OR'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'new_user_only',
        rule_config: {},
        rule_order: 1,
        priority: 10,
        is_negative: false
      },
      {
        id: 'rule-2',
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['pro', 'enterprise'] },
        rule_order: 2,
        priority: 20,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-2'],
      finalResult: true,
      passCount: 1,
      failCount: 1
    }
  },
  {
    id: 'PR-007',
    name: '优先级判定 - 高优先级规则优先',
    description: '两条规则冲突，按优先级选择',
    user: {
      id: 'user-pro',
      subscriptions: [{ id: 'sub-1', status: 'active' }],
      tier: 'pro',
      subscriptionCount: 3
    },
    rules: [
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
        rule_config: { minCount: 2, maxCount: 10 },
        priority: 50,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-low', 'rule-high'],
      topPriorityRule: 'rule-high',
      finalResult: true
    }
  },
  {
    id: 'PR-008',
    name: '否定规则 - 排除特定等级',
    description: '企业版用户被否定规则排除',
    user: {
      id: 'user-enterprise',
      subscriptions: [{ id: 'sub-1', status: 'active' }],
      tier: 'enterprise'
    },
    rules: [
      {
        id: 'rule-neg',
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['enterprise'] },
        priority: 10,
        is_negative: true
      }
    ],
    options: {},
    expected: {
      matchedRules: [],
      finalResult: false,
      isNegativeMatch: true
    }
  },
  {
    id: 'PR-009',
    name: '首次购买规则 - 从未参与过',
    description: '用户从未参与过该活动',
    user: {
      id: 'user-first',
      subscriptions: [{ id: 'sub-1', status: 'active' }],
      tier: 'pro'
    },
    rules: [
      {
        id: 'rule-1',
        rule_type: 'first_purchase',
        rule_config: {},
        priority: 10,
        is_negative: false
      }
    ],
    options: {
      promotionId: 'promo-1',
      pastParticipations: []
    },
    expected: {
      matchedRules: ['rule-1'],
      finalResult: true
    }
  },
  {
    id: 'PR-010',
    name: '日期范围规则 - 在有效期内',
    description: '当前日期在规则指定范围内',
    user: {
      id: 'user-any',
      subscriptions: [],
      tier: 'free'
    },
    rules: [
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
    ],
    options: {
      currentDate: '2024-06-15'
    },
    expected: {
      matchedRules: ['rule-date'],
      finalResult: true
    }
  },
  {
    id: 'PR-011',
    name: '计划限定规则 - 在允许列表中',
    description: '用户订阅的计划在允许列表中',
    user: {
      id: 'user-plan-pro',
      subscriptions: [{ id: 'sub-1', status: 'active', plan_id: 'plan-pro-monthly' }],
      tier: 'pro'
    },
    rules: [
      {
        id: 'rule-plan',
        rule_type: 'plan_restricted',
        rule_config: { allowedPlans: ['plan-pro-monthly', 'plan-enterprise-yearly'] },
        priority: 10,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-plan'],
      finalResult: true
    }
  },
  {
    id: 'PR-012',
    name: '订阅次数规则 - 满足最低次数',
    description: '用户订阅次数满足最低要求',
    user: {
      id: 'user-multi',
      subscriptions: [
        { id: 'sub-1', status: 'active' },
        { id: 'sub-2', status: 'active' },
        { id: 'sub-3', status: 'cancelled' }
      ],
      tier: 'pro',
      subscriptionCount: 3
    },
    rules: [
      {
        id: 'rule-count',
        rule_type: 'subscription_count',
        rule_config: { minCount: 2, maxCount: 5 },
        priority: 10,
        is_negative: false
      }
    ],
    options: {},
    expected: {
      matchedRules: ['rule-count'],
      finalResult: true
    }
  }
];

module.exports = goldenCases;
