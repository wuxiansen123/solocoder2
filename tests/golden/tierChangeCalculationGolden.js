const moment = require('moment');

const goldenCases = [
  {
    id: 'TC-001',
    name: '升级 - 立即生效 - 月度计划',
    description: '月度99升级199，第10天升级，剩余20天',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 99,
    newPlanPrice: 199,
    subscription: {
      startDate: '2024-01-01',
      currentPeriodEnd: '2024-02-01'
    },
    upgradeDate: '2024-01-11',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 10,
      daysRemaining: 21,
      totalDays: 31,
      prorationRatio: '0.677419',
      oldRemainingValue: 67.06,
      newProrationCost: 134.71,
      additionalCharge: 67.65,
      refundAmount: 0,
      totalAmount: 67.65
    }
  },
  {
    id: 'TC-002',
    name: '降级 - 立即生效 - 月度计划',
    description: '月度199降级99，第10天降级，剩余20天',
    scenario: 'downgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 199,
    newPlanPrice: 99,
    subscription: {
      startDate: '2024-01-01',
      currentPeriodEnd: '2024-02-01'
    },
    upgradeDate: '2024-01-11',
    expected: {
      isUpgrade: false,
      isDowngrade: true,
      daysUsed: 10,
      daysRemaining: 21,
      totalDays: 31,
      prorationRatio: '0.677419',
      oldRemainingValue: 134.94,
      newProrationCost: 67.06,
      additionalCharge: 0,
      refundAmount: 67.88,
      totalAmount: -67.88
    }
  },
  {
    id: 'TC-003',
    name: '升级 - 下周期生效 - 月度计划',
    description: '月度99升级199，下周期生效无按比例',
    scenario: 'upgrade',
    effectiveStrategy: 'next_cycle',
    billingCycle: 'monthly',
    oldPlanPrice: 99,
    newPlanPrice: 199,
    subscription: {
      startDate: '2024-01-01',
      currentPeriodEnd: '2024-02-01'
    },
    upgradeDate: '2024-01-11',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      prorationRatio: '0.000000',
      oldRemainingValue: 0,
      newProrationCost: 0,
      additionalCharge: 199,
      refundAmount: 0,
      totalAmount: 199
    }
  },
  {
    id: 'TC-004',
    name: '闰年2月29日升级 - 3月31日结束',
    description: '闰年边界测试：2月29升级，周期3月31结束',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 99,
    newPlanPrice: 199,
    subscription: {
      startDate: '2024-02-29',
      currentPeriodEnd: '2024-03-31'
    },
    upgradeDate: '2024-03-15',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 16,
      daysRemaining: 16,
      totalDays: 32,
      prorationRatio: '0.500000',
      oldRemainingValue: 49.50,
      newProrationCost: 99.50,
      additionalCharge: 50.00,
      refundAmount: 0,
      totalAmount: 50.00
    }
  },
  {
    id: 'TC-005',
    name: '跨年测试 - 12月31日升级',
    description: '跨年边界：12月31日升级，周期次年1月31结束',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 100,
    newPlanPrice: 200,
    subscription: {
      startDate: '2024-12-01',
      currentPeriodEnd: '2025-01-01'
    },
    upgradeDate: '2024-12-31',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 30,
      daysRemaining: 1,
      totalDays: 31,
      prorationRatio: '0.032258',
      oldRemainingValue: 3.23,
      newProrationCost: 6.45,
      additionalCharge: 3.22,
      refundAmount: 0,
      totalAmount: 3.22
    }
  },
  {
    id: 'TC-006',
    name: '3月31日与4月30日边界',
    description: '大小月边界：3月31到4月30，30天周期',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 150,
    newPlanPrice: 300,
    subscription: {
      startDate: '2024-03-31',
      currentPeriodEnd: '2024-04-30'
    },
    upgradeDate: '2024-04-15',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 15,
      daysRemaining: 15,
      totalDays: 30,
      prorationRatio: '0.500000',
      oldRemainingValue: 75.00,
      newProrationCost: 150.00,
      additionalCharge: 75.00,
      refundAmount: 0,
      totalAmount: 75.00
    }
  },
  {
    id: 'TC-007',
    name: '季度计划升级',
    description: '季度297升级597，第45天升级',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'quarterly',
    oldPlanPrice: 297,
    newPlanPrice: 597,
    subscription: {
      startDate: '2024-01-01',
      currentPeriodEnd: '2024-04-01'
    },
    upgradeDate: '2024-02-14',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 44,
      daysRemaining: 47,
      totalDays: 91,
      prorationRatio: '0.516484',
      oldRemainingValue: 153.40,
      newProrationCost: 308.34,
      additionalCharge: 154.94,
      refundAmount: 0,
      totalAmount: 154.94
    }
  },
  {
    id: 'TC-008',
    name: '年度计划降级',
    description: '年度1188降级594，第180天降级',
    scenario: 'downgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'yearly',
    oldPlanPrice: 1188,
    newPlanPrice: 594,
    subscription: {
      startDate: '2024-01-01',
      currentPeriodEnd: '2025-01-01'
    },
    upgradeDate: '2024-06-29',
    expected: {
      isUpgrade: false,
      isDowngrade: true,
      daysUsed: 180,
      daysRemaining: 186,
      totalDays: 366,
      prorationRatio: '0.508197',
      oldRemainingValue: 604.52,
      newProrationCost: 302.26,
      additionalCharge: 0,
      refundAmount: 302.26,
      totalAmount: -302.26
    }
  },
  {
    id: 'TC-009',
    name: '非闰年2月边界',
    description: '非闰年：2月无29日，从2月28到3月28，29天',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 99,
    newPlanPrice: 199,
    subscription: {
      startDate: '2023-02-28',
      currentPeriodEnd: '2023-03-28'
    },
    upgradeDate: '2023-03-14',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 14,
      daysRemaining: 14,
      totalDays: 28,
      prorationRatio: '0.500000',
      oldRemainingValue: 49.50,
      newProrationCost: 99.50,
      additionalCharge: 50.00,
      refundAmount: 0,
      totalAmount: 50.00
    }
  },
  {
    id: 'TC-010',
    name: '刚好周期最后一天升级',
    description: '周期最后一天升级，剩余0天',
    scenario: 'upgrade',
    effectiveStrategy: 'immediate',
    billingCycle: 'monthly',
    oldPlanPrice: 99,
    newPlanPrice: 199,
    subscription: {
      startDate: '2024-01-01',
      currentPeriodEnd: '2024-02-01'
    },
    upgradeDate: '2024-01-31',
    expected: {
      isUpgrade: true,
      isDowngrade: false,
      daysUsed: 30,
      daysRemaining: 1,
      totalDays: 31,
      prorationRatio: '0.032258',
      oldRemainingValue: 3.19,
      newProrationCost: 6.42,
      additionalCharge: 3.23,
      refundAmount: 0,
      totalAmount: 3.23
    }
  }
];

module.exports = goldenCases;
