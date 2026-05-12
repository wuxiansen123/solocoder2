const { expect } = require('chai');
const sinon = require('sinon');
const upgradeRecommendationService = require('../src/services/upgradeRecommendationService');
const { 
  UserSubscription, 
  SubscriptionPlan, 
  MembershipTier,
  User,
  UpgradeRecommendation,
  TierChangeCalculation
} = require('../src/models');
const moment = require('moment');

describe('upgradeRecommendationService', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('calculateTierChange', () => {
    it('应该计算升级费用（立即生效）', async () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        start_date: moment().subtract(10, 'days').toDate(),
        current_period_end: moment().add(20, 'days').toDate(),
        billing_cycle: 'monthly',
        unit_price: 99,
        quantity: 1,
        status: 'active',
        plan: {
          id: 'plan-1',
          price: 99,
          billing_cycle: 'monthly',
          tier_id: 'tier-1'
        },
        toJSON: function() { return this; }
      };

      const mockNewPlan = {
        id: 'plan-2',
        name: '专业版月度',
        price: 199,
        billing_cycle: 'monthly',
        tier_id: 'tier-2'
      };

      sandbox.stub(UserSubscription, 'findOne').resolves(mockSubscription);
      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockNewPlan);
      sandbox.stub(User, 'findByPk').resolves({ id: 'user-1', tier: 'free' });
      sandbox.stub(MembershipTier, 'findByPk').resolves({
        id: 'tier-2',
        benefits: [],
        toJSON: () => ({ id: 'tier-2', benefits: [] })
      });

      const result = await upgradeRecommendationService.calculateTierChange(
        'user-1',
        'plan-2',
        { effectiveStrategy: 'immediate' }
      );

      expect(result.change_type).to.equal('upgrade');
      expect(result.effective_strategy).to.equal('immediate');
      expect(result.proration_amount).to.be.a('number');
      expect(result.new_plan_name).to.equal('专业版月度');
    });

    it('应该计算降级退款（立即生效）', async () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        start_date: moment().subtract(15, 'days').toDate(),
        current_period_end: moment().add(15, 'days').toDate(),
        billing_cycle: 'monthly',
        unit_price: 199,
        quantity: 1,
        status: 'active',
        plan: {
          id: 'plan-1',
          price: 199,
          billing_cycle: 'monthly',
          tier_id: 'tier-1'
        },
        toJSON: function() { return this; }
      };

      const mockNewPlan = {
        id: 'plan-2',
        name: '免费版',
        price: 0,
        billing_cycle: 'monthly',
        tier_id: 'tier-2'
      };

      sandbox.stub(UserSubscription, 'findOne').resolves(mockSubscription);
      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockNewPlan);
      sandbox.stub(User, 'findByPk').resolves({ id: 'user-1', tier: 'pro' });
      sandbox.stub(MembershipTier, 'findByPk').resolves({
        id: 'tier-2',
        benefits: [],
        toJSON: () => ({ id: 'tier-2', benefits: [] })
      });

      const result = await upgradeRecommendationService.calculateTierChange(
        'user-1',
        'plan-2',
        { effectiveStrategy: 'immediate' }
      );

      expect(result.change_type).to.equal('downgrade');
      expect(result.refund_amount).to.be.a('number');
      expect(result.refund_amount).to.be.greaterThan(0);
    });

    it('应该计算下周期生效的升级费用', async () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        start_date: moment().subtract(10, 'days').toDate(),
        current_period_end: moment().add(20, 'days').toDate(),
        billing_cycle: 'monthly',
        unit_price: 99,
        quantity: 1,
        status: 'active',
        plan: {
          id: 'plan-1',
          price: 99,
          billing_cycle: 'monthly',
          tier_id: 'tier-1'
        },
        toJSON: function() { return this; }
      };

      const mockNewPlan = {
        id: 'plan-2',
        name: '专业版月度',
        price: 199,
        billing_cycle: 'monthly',
        tier_id: 'tier-2'
      };

      sandbox.stub(UserSubscription, 'findOne').resolves(mockSubscription);
      sandbox.stub(SubscriptionPlan, 'findByPk').resolves(mockNewPlan);
      sandbox.stub(User, 'findByPk').resolves({ id: 'user-1', tier: 'free' });
      sandbox.stub(MembershipTier, 'findByPk').resolves({
        id: 'tier-2',
        benefits: [],
        toJSON: () => ({ id: 'tier-2', benefits: [] })
      });

      const result = await upgradeRecommendationService.calculateTierChange(
        'user-1',
        'plan-2',
        { effectiveStrategy: 'next_cycle' }
      );

      expect(result.change_type).to.equal('upgrade');
      expect(result.effective_strategy).to.equal('next_cycle');
      expect(result.proration_amount).to.equal(0);
      expect(result.refund_amount).to.equal(0);
      expect(result.additional_charge).to.equal(199);
    });
  });

  describe('calculateProration', () => {
    it('应该计算按天比例的费用', () => {
      const mockSubscription = {
        start_date: moment().subtract(10, 'days').toDate(),
        current_period_end: moment().add(20, 'days').toDate(),
        unit_price: 99
      };

      const mockNewPlan = {
        price: 199
      };

      const result = upgradeRecommendationService.calculateProration(
        mockSubscription,
        mockNewPlan,
        'immediate'
      );

      expect(result.isUpgrade).to.be.true;
      expect(result.daysUsed).to.be.a('number');
      expect(result.daysRemaining).to.be.a('number');
      expect(result.totalDays).to.be.greaterThan(0);
    });
  });

  describe('determineDataRetentionStrategy', () => {
    it('应该返回降级时的数据保留策略', () => {
      const oldTier = {
        data_quota_gb: 100,
        api_calls_per_month: 10000
      };

      const newTier = {
        data_quota_gb: 50,
        api_calls_per_month: 5000
      };

      const result = upgradeRecommendationService.determineDataRetentionStrategy(
        oldTier,
        newTier
      );

      expect(result.strategy).to.be.a('string');
      expect(result.overLimitItems).to.be.an('array');
    });

    it('应该在升级时返回无限制策略', () => {
      const oldTier = {
        data_quota_gb: 50
      };

      const newTier = {
        data_quota_gb: 100
      };

      const result = upgradeRecommendationService.determineDataRetentionStrategy(
        oldTier,
        newTier
      );

      expect(result.strategy).to.equal('unlimited');
      expect(result.overLimitItems).to.have.lengthOf(0);
    });
  });

  describe('generateRecommendations', () => {
    it('应该生成升级推荐', async () => {
      const mockSubscription = {
        id: 'sub-1',
        user_id: 'user-1',
        plan_id: 'plan-1',
        plan: {
          id: 'plan-1',
          tier_id: 'tier-1',
          price: 99,
          billing_cycle: 'monthly',
          tier: {
            display_order: 1
          }
        },
        toJSON: function() { return this; }
      };

      const mockPlans = [
        {
          id: 'plan-2',
          name: '专业版月度',
          price: 199,
          billing_cycle: 'monthly',
          tier_id: 'tier-2',
          tier: {
            id: 'tier-2',
            display_order: 2,
            benefits: []
          },
          toJSON: function() { return this; }
        }
      ];

      sandbox.stub(UserSubscription, 'findOne').resolves(mockSubscription);
      sandbox.stub(SubscriptionPlan, 'findAll').resolves(mockPlans);
      sandbox.stub(MembershipTier, 'findAll').resolves([
        { id: 'tier-1', display_order: 1 },
        { id: 'tier-2', display_order: 2 }
      ]);
      sandbox.stub(UpgradeRecommendation, 'bulkCreate').resolves([]);

      const result = await upgradeRecommendationService.generateRecommendations(
        'user-1',
        { limit: 3 }
      );

      expect(result.recommendations).to.be.an('array');
      expect(result.summary).to.be.an('object');
    });
  });

  describe('calculateUpgradeScore', () => {
    it('应该计算升级推荐得分', () => {
      const result = upgradeRecommendationService.calculateUpgradeScore(199, 99, 0.8);

      expect(result).to.be.a('number');
      expect(result).to.be.greaterThan(0);
    });
  });

  describe('trackRecommendationDisplay', () => {
    it('应该记录推荐展示次数', async () => {
      const mockRecommendation = {
        id: 'rec-1',
        display_count: 0,
        update: sinon.stub().resolves()
      };

      sandbox.stub(UpgradeRecommendation, 'findByPk').resolves(mockRecommendation);

      await upgradeRecommendationService.trackRecommendationDisplay('rec-1');

      expect(mockRecommendation.update.calledOnce).to.be.true;
      expect(mockRecommendation.update.calledWith({ display_count: 1 })).to.be.true;
    });
  });

  describe('trackRecommendationClick', () => {
    it('应该记录推荐点击次数', async () => {
      const mockRecommendation = {
        id: 'rec-1',
        click_count: 0,
        update: sinon.stub().resolves()
      };

      sandbox.stub(UpgradeRecommendation, 'findByPk').resolves(mockRecommendation);

      await upgradeRecommendationService.trackRecommendationClick('rec-1');

      expect(mockRecommendation.update.calledOnce).to.be.true;
      expect(mockRecommendation.update.calledWith({ click_count: 1 })).to.be.true;
    });
  });
});
