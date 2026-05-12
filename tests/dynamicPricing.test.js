const { expect } = require('chai');
const sinon = require('sinon');
const dynamicPricingService = require('../src/services/dynamicPricingService');
const { 
  DynamicPricingRule,
  SubscriptionPlan,
  UserSubscription,
  User
} = require('../src/models');
const moment = require('moment');

describe('dynamicPricingService', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('calculatePrice', () => {
    it('应该计算基础价格', async () => {
      const mockPlan = {
        id: 'plan-1',
        name: '专业版月度',
        price: 99,
        billing_cycle: 'monthly',
        tier_id: 'tier-1',
        is_active: true,
        toJSON: function() { return this; }
      };

      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockPlan);
      sandbox.stub(DynamicPricingRule, 'findAll').resolves([]);
      sandbox.stub(UserSubscription, 'findOne').resolves(null);
      sandbox.stub(User, 'findByPk').resolves({
        id: 'user-1',
        created_at: moment().subtract(3, 'months').toDate(),
        toJSON: function() { return this; }
      });

      const result = await dynamicPricingService.calculatePrice('plan-1', 'user-1', {
        billingCycles: 1
      });

      expect(result.original_price).to.equal(99);
      expect(result.final_price).to.equal(99);
      expect(result.total_discount).to.equal(0);
    });

    it('应该应用长期订阅折扣', async () => {
      const mockPlan = {
        id: 'plan-1',
        name: '专业版年度',
        price: 99,
        billing_cycle: 'monthly',
        tier_id: 'tier-1',
        is_active: true,
        toJSON: function() { return this; }
      };

      const mockRule = {
        id: 'rule-1',
        rule_type: 'long_term_discount',
        conditions: { minCycles: 3 },
        adjustments: { discountPercentage: 10 },
        priority: 10,
        is_active: true,
        target_plans: null,
        target_tiers: null,
        toJSON: function() { return this; }
      };

      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockPlan);
      sandbox.stub(DynamicPricingRule, 'findAll').resolves([mockRule]);
      sandbox.stub(UserSubscription, 'findOne').resolves(null);
      sandbox.stub(User, 'findByPk').resolves({
        id: 'user-1',
        created_at: moment().subtract(3, 'months').toDate(),
        toJSON: function() { return this; }
      });

      const result = await dynamicPricingService.calculatePrice('plan-1', 'user-1', {
        billingCycles: 3
      });

      expect(result.original_price).to.equal(297);
      expect(result.final_price).to.be.lessThan(297);
      expect(result.total_discount).to.be.greaterThan(0);
    });
  });

  describe('evaluateLongTermDiscount', () => {
    it('应该返回3个月订阅10%折扣', () => {
      const result = dynamicPricingService.evaluateLongTermDiscount(100, 3);

      expect(result.applicable).to.be.true;
      expect(result.discountPercentage).to.equal(10);
      expect(result.discountAmount).to.equal(30);
      expect(result.finalPrice).to.equal(270);
    });

    it('应该返回6个月订阅15%折扣', () => {
      const result = dynamicPricingService.evaluateLongTermDiscount(100, 6);

      expect(result.applicable).to.be.true;
      expect(result.discountPercentage).to.equal(15);
      expect(result.discountAmount).to.equal(90);
    });

    it('应该返回12个月订阅17%折扣', () => {
      const result = dynamicPricingService.evaluateLongTermDiscount(100, 12);

      expect(result.applicable).to.be.true;
      expect(result.discountPercentage).to.equal(17);
      expect(result.discountAmount).to.equal(204);
    });

    it('应该在订阅周期少于3个月时不应用折扣', () => {
      const result = dynamicPricingService.evaluateLongTermDiscount(100, 1);

      expect(result.applicable).to.be.false;
      expect(result.discountPercentage).to.equal(0);
    });
  });

  describe('evaluateLoyaltyDiscount', () => {
    it('应该返回6个月会员5%折扣', () => {
      const userCreatedAt = moment().subtract(7, 'months').toDate();

      const result = dynamicPricingService.evaluateLoyaltyDiscount(100, userCreatedAt);

      expect(result.applicable).to.be.true;
      expect(result.discountPercentage).to.equal(5);
      expect(result.discountAmount).to.equal(5);
    });

    it('应该返回12个月会员8%折扣', () => {
      const userCreatedAt = moment().subtract(13, 'months').toDate();

      const result = dynamicPricingService.evaluateLoyaltyDiscount(100, userCreatedAt);

      expect(result.applicable).to.be.true;
      expect(result.discountPercentage).to.equal(8);
      expect(result.discountAmount).to.equal(8);
    });

    it('应该返回24个月会员10%折扣', () => {
      const userCreatedAt = moment().subtract(25, 'months').toDate();

      const result = dynamicPricingService.evaluateLoyaltyDiscount(100, userCreatedAt);

      expect(result.applicable).to.be.true;
      expect(result.discountPercentage).to.equal(10);
      expect(result.discountAmount).to.equal(10);
    });

    it('应该在会员少于6个月时不应用折扣', () => {
      const userCreatedAt = moment().subtract(3, 'months').toDate();

      const result = dynamicPricingService.evaluateLoyaltyDiscount(100, userCreatedAt);

      expect(result.applicable).to.be.false;
      expect(result.discountPercentage).to.equal(0);
    });
  });

  describe('evaluateUsageBasedPricing', () => {
    it('应该计算使用量阶梯定价', () => {
      const basePrice = 100;
      const usageMetrics = { apiCalls: 5000 };
      const tiers = [
        { minUsage: 0, maxUsage: 1000, price: 0 },
        { minUsage: 1000, maxUsage: 5000, price: 50 },
        { minUsage: 5000, maxUsage: null, price: 100 }
      ];

      const result = dynamicPricingService.evaluateUsageBasedPricing(
        basePrice,
        usageMetrics,
        tiers
      );

      expect(result.applicable).to.be.true;
      expect(result.totalPrice).to.equal(200);
      expect(result.usageCharges).to.be.an('array');
    });

    it('应该在无使用量时只返回基础价格', () => {
      const result = dynamicPricingService.evaluateUsageBasedPricing(100, {}, null);

      expect(result.applicable).to.be.false;
      expect(result.totalPrice).to.equal(100);
    });
  });

  describe('getLongTermDiscountTiers', () => {
    it('应该返回长期订阅折扣梯价', () => {
      const result = dynamicPricingService.getLongTermDiscountTiers();

      expect(result).to.be.an('array');
      expect(result.length).to.be.greaterThan(0);
      expect(result[0].cycles).to.equal(3);
      expect(result[0].discountPercentage).to.equal(10);
    });
  });

  describe('getLoyaltyDiscountInfo', () => {
    it('应该返回用户忠诚度折扣信息', async () => {
      const mockUser = {
        id: 'user-1',
        created_at: moment().subtract(10, 'months').toDate(),
        toJSON: function() { return this; }
      };

      sandbox.stub(User, 'findByPk').resolves(mockUser);

      const result = await dynamicPricingService.getLoyaltyDiscountInfo('user-1');

      expect(result.tier).to.be.a('string');
      expect(result.membershipMonths).to.equal(10);
      expect(result.discountPercentage).to.equal(5);
    });
  });

  describe('getPricingPreview', () => {
    it('应该返回定价预览', async () => {
      const mockPlan = {
        id: 'plan-1',
        name: '专业版',
        price: 99,
        billing_cycle: 'monthly',
        tier_id: 'tier-1',
        is_active: true,
        toJSON: function() { return this; }
      };

      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockPlan);
      sandbox.stub(DynamicPricingRule, 'findAll').resolves([]);
      sandbox.stub(UserSubscription, 'findOne').resolves(null);
      sandbox.stub(User, 'findByPk').resolves({
        id: 'user-1',
        created_at: moment().subtract(1, 'month').toDate(),
        toJSON: function() { return this; }
      });

      const result = await dynamicPricingService.getPricingPreview('plan-1', 'user-1', {
        billingCyclesOptions: [1, 3, 6, 12]
      });

      expect(result.plan_name).to.equal('专业版');
      expect(result.billing_options).to.be.an('array');
      expect(result.billing_options.length).to.equal(4);
    });
  });

  describe('getPricingStats', () => {
    it('应该返回定价统计', async () => {
      sandbox.stub(DynamicPricingRule, 'count')
        .onFirstCall().resolves(5)
        .onSecondCall().resolves(3);
      sandbox.stub(DynamicPricingRule, 'findAll').resolves([
        { rule_type: 'long_term_discount' },
        { rule_type: 'loyalty_discount' },
        { rule_type: 'usage_based' }
      ]);

      const result = await dynamicPricingService.getPricingStats();

      expect(result.total_rules).to.equal(5);
      expect(result.active_rules).to.equal(3);
      expect(result.rule_type_breakdown).to.be.an('object');
    });
  });

  describe('createRule', () => {
    it('应该创建新的定价规则', async () => {
      const ruleData = {
        name: '长期订阅折扣',
        description: '3个月10%折扣',
        rule_type: 'long_term_discount',
        is_active: true,
        conditions: { minCycles: 3 },
        adjustments: { discountPercentage: 10 }
      };

      sandbox.stub(DynamicPricingRule, 'create').resolves({
        id: 'rule-1',
        ...ruleData
      });

      const result = await dynamicPricingService.createRule(ruleData, 'admin');

      expect(result.name).to.equal('长期订阅折扣');
      expect(result.rule_type).to.equal('long_term_discount');
    });
  });

  describe('calculateRenewalPrice', () => {
    it('应该计算续费价格', async () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        plan_id: 'plan-1',
        plan: {
          id: 'plan-1',
          price: 99,
          billing_cycle: 'monthly'
        },
        toJSON: function() { return this; }
      };

      sandbox.stub(UserSubscription, 'findByPk').resolves(mockSubscription);
      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockSubscription.plan);
      sandbox.stub(DynamicPricingRule, 'findAll').resolves([]);
      sandbox.stub(User, 'findByPk').resolves({
        id: 'user-1',
        created_at: moment().subtract(1, 'month').toDate(),
        toJSON: function() { return this; }
      });

      const result = await dynamicPricingService.calculateRenewalPrice('sub-1', {
        billingCycles: 1
      });

      expect(result.original_price).to.equal(99);
      expect(result.is_renewal).to.be.true;
    });
  });
});
