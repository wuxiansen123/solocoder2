const { expect } = require('chai');
const sinon = require('sinon');
const subscriptionService = require('../src/services/subscriptionService');
const { UserSubscription, SubscriptionPlan, SubscriptionChange } = require('../src/models');
const { publishToQueue } = require('../src/config/rabbitmq');

describe('subscriptionService', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('calculateNextBillingDate', () => {
    it('应该正确计算月度账单日期', () => {
      const startDate = new Date('2024-01-15T00:00:00.000Z');
      const result = subscriptionService.calculateNextBillingDate(startDate, 'monthly', 1);
      
      expect(result.getMonth()).to.equal(1);
    });

    it('应该正确计算年度账单日期', () => {
      const startDate = new Date('2024-01-15T00:00:00.000Z');
      const result = subscriptionService.calculateNextBillingDate(startDate, 'yearly', 1);
      
      expect(result.getFullYear()).to.equal(2025);
    });

    it('应该正确计算季度账单日期', () => {
      const startDate = new Date('2024-01-15T00:00:00.000Z');
      const result = subscriptionService.calculateNextBillingDate(startDate, 'quarterly', 1);
      
      expect(result.getMonth()).to.equal(3);
    });
  });

  describe('formatPlan', () => {
    it('应该正确格式化订阅计划数据', () => {
      const mockPlan = {
        id: '1',
        tier_id: 'tier-1',
        code: 'pro_monthly',
        name: '专业版月度',
        description: '专业版月度订阅',
        billing_cycle: 'monthly',
        billing_interval: 1,
        base_price: 99.00,
        currency: 'CNY',
        pricing_strategy: 'standard',
        is_active: true,
        has_trial: true,
        trial_days: 14,
        is_visible: true,
        sort_order: 1,
        created_at: new Date(),
        updated_at: new Date(),
        tier: { name: '专业版', code: 'pro' },
        toJSON: function() { return this; }
      };

      const result = subscriptionService.formatPlan(mockPlan);

      expect(result.id).to.equal('1');
      expect(result.code).to.equal('pro_monthly');
      expect(result.basePrice).to.equal(99.00);
      expect(result.billingCycle).to.equal('monthly');
      expect(result.tierName).to.equal('专业版');
    });
  });

  describe('createSubscription', () => {
    it('应该创建新订阅', async () => {
      const userId = 'user-1';
      const planId = 'plan-1';

      sandbox.stub(SubscriptionPlan, 'findByPk').resolves({
        id: planId,
        is_active: true,
        tier_id: 'tier-1',
        billing_cycle: 'monthly',
        has_trial: true,
        trial_days: 14
      });

      sandbox.stub(subscriptionService, 'getActiveSubscription').resolves(null);
      sandbox.stub(UserSubscription, 'create').resolves({
        id: 'subscription-1',
        user_id: userId,
        plan_id: planId,
        tier_id: 'tier-1'
      });
      sandbox.stub(SubscriptionChange, 'create').resolves();
      sandbox.stub(publishToQueue).resolves();
      sandbox.stub(subscriptionService, 'getSubscriptionById').resolves({
        id: 'subscription-1',
        userId,
        planId
      });

      const result = await subscriptionService.createSubscription(userId, planId, { useTrial: true });

      expect(result.userId).to.equal(userId);
      expect(result.planId).to.equal(planId);
    });

    it('应该在用户已有活跃订阅时抛出错误', async () => {
      sandbox.stub(SubscriptionPlan, 'findByPk').resolves({
        id: 'plan-1',
        is_active: true
      });
      sandbox.stub(subscriptionService, 'getActiveSubscription').resolves({
        id: 'existing-sub',
        status: 'active'
      });

      try {
        await subscriptionService.createSubscription('user-1', 'plan-1');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('EXISTING_ACTIVE_SUBSCRIPTION');
      }
    });

    it('应该在计划无效时抛出错误', async () => {
      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(null);

      try {
        await subscriptionService.createSubscription('user-1', 'invalid-plan');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('PLAN_INACTIVE');
      }
    });
  });

  describe('cancelSubscription', () => {
    it('应该取消订阅（周期结束时）', async () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        status: 'active',
        plan_id: 'plan-1',
        tier_id: 'tier-1',
        update: sinon.stub().resolves()
      };

      sandbox.stub(UserSubscription, 'findOne').resolves(mockSubscription);
      sandbox.stub(SubscriptionChange, 'create').resolves();
      sandbox.stub(subscriptionService, 'getSubscriptionById').resolves({
        id: 'sub-1',
        status: 'active',
        cancelAtPeriodEnd: true
      });

      const result = await subscriptionService.cancelSubscription('sub-1', 'user-1', {
        reason: '不需要了',
        cancelAtPeriodEnd: true
      });

      expect(mockSubscription.update.calledOnce).to.be.true;
    });
  });

  describe('formatSubscription', () => {
    it('应该正确格式化订阅数据', () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        plan_id: 'plan-1',
        tier_id: 'tier-1',
        status: 'active',
        quantity: 1,
        current_period_start: new Date('2024-01-01'),
        current_period_end: new Date('2024-02-01'),
        trial_start: null,
        trial_end: null,
        cancel_at_period_end: false,
        cancelled_at: null,
        cancellation_reason: null,
        next_billing_at: new Date('2024-02-01'),
        auto_renew: true,
        created_at: new Date(),
        updated_at: new Date(),
        user: { email: 'test@example.com', name: '测试用户' },
        plan: { name: '专业版月度', code: 'pro_monthly' },
        tier: { name: '专业版', code: 'pro' },
        toJSON: function() { return this; }
      };

      const result = subscriptionService.formatSubscription(mockSubscription);

      expect(result.id).to.equal('sub-1');
      expect(result.status).to.equal('active');
      expect(result.userEmail).to.equal('test@example.com');
      expect(result.planName).to.equal('专业版月度');
      expect(result.tierName).to.equal('专业版');
      expect(result.autoRenew).to.be.true;
    });
  });
});
