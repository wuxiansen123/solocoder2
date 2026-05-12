const { expect } = require('chai');
const sinon = require('sinon');
const membershipTierService = require('../src/services/membershipTierService');
const { MembershipTier, MembershipTierBenefit, UserSubscription } = require('../src/models');
const { cacheClient } = require('../src/config/redis');

describe('membershipTierService', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('getAllTiers', () => {
    it('应该返回缓存的会员等级列表', async () => {
      const mockTiers = [
        { id: '1', code: 'free', name: '免费版' },
        { id: '2', code: 'pro', name: '专业版' }
      ];

      sandbox.stub(cacheClient, 'get').resolves(mockTiers);

      const result = await membershipTierService.getAllTiers(false);

      expect(result).to.deep.equal(mockTiers);
    });

    it('应该从数据库获取并缓存会员等级列表', async () => {
      const mockTiers = [
        {
          id: '1',
          code: 'free',
          name: '免费版',
          benefits: [],
          toJSON: () => ({ id: '1', code: 'free', name: '免费版', benefits: [] })
        }
      ];

      sandbox.stub(cacheClient, 'get').resolves(null);
      sandbox.stub(cacheClient, 'set').resolves();
      sandbox.stub(MembershipTier, 'findAll').resolves(mockTiers);

      const result = await membershipTierService.getAllTiers(false);

      expect(result).to.be.an('array');
      expect(cacheClient.set.calledOnce).to.be.true;
    });
  });

  describe('getTierById', () => {
    it('应该返回缓存的会员等级', async () => {
      const mockTier = { id: '1', code: 'free', name: '免费版' };

      sandbox.stub(cacheClient, 'get').resolves(mockTier);

      const result = await membershipTierService.getTierById('1');

      expect(result).to.deep.equal(mockTier);
    });

    it('应该在会员等级不存在时抛出错误', async () => {
      sandbox.stub(cacheClient, 'get').resolves(null);
      sandbox.stub(MembershipTier, 'findByPk').resolves(null);

      try {
        await membershipTierService.getTierById('nonexistent');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('TIER_NOT_FOUND');
      }
    });
  });

  describe('createTier', () => {
    it('应该创建新的会员等级', async () => {
      const tierData = {
        code: 'test',
        name: '测试等级',
        benefits: [
          { benefit_type: 'feature', benefit_key: 'test', benefit_value: 'true' }
        ]
      };

      sandbox.stub(MembershipTier, 'findOne').resolves(null);
      sandbox.stub(MembershipTier, 'create').resolves({
        id: 'test-id',
        ...tierData,
        benefits: []
      });
      sandbox.stub(membershipTierService, 'createBenefits').resolves();
      sandbox.stub(membershipTierService, 'invalidateTierCache').resolves();
      sandbox.stub(membershipTierService, 'getTierById').resolves({ id: 'test-id', ...tierData });

      const result = await membershipTierService.createTier(tierData);

      expect(result.code).to.equal('test');
      expect(result.name).to.equal('测试等级');
    });

    it('应该在等级代码已存在时抛出错误', async () => {
      sandbox.stub(MembershipTier, 'findOne').resolves({ id: '1', code: 'test' });

      try {
        await membershipTierService.createTier({ code: 'test', name: '测试' });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('TIER_CODE_DUPLICATE');
      }
    });
  });

  describe('deleteTier', () => {
    it('应该删除会员等级', async () => {
      const mockTier = {
        id: '1',
        code: 'test',
        destroy: sinon.stub().resolves()
      };

      sandbox.stub(MembershipTier, 'findByPk').resolves(mockTier);
      sandbox.stub(UserSubscription, 'count').resolves(0);
      sandbox.stub(membershipTierService, 'invalidateTierCache').resolves();

      const result = await membershipTierService.deleteTier('1');

      expect(result.success).to.be.true;
      expect(mockTier.destroy.calledOnce).to.be.true;
    });

    it('应该在存在活跃订阅时拒绝删除', async () => {
      sandbox.stub(MembershipTier, 'findByPk').resolves({ id: '1', code: 'test' });
      sandbox.stub(UserSubscription, 'count').resolves(5);

      try {
        await membershipTierService.deleteTier('1');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('TIER_HAS_ACTIVE_SUBSCRIPTIONS');
      }
    });
  });

  describe('formatTierWithBenefits', () => {
    it('应该正确格式化会员等级数据', () => {
      const mockTier = {
        id: '1',
        code: 'pro',
        name: '专业版',
        description: '专业版会员',
        display_order: 2,
        is_active: true,
        min_subscription_value: 100,
        upgrade_criteria: null,
        downgrade_criteria: null,
        created_at: new Date(),
        updated_at: new Date(),
        benefits: [
          {
            benefit_type: 'storage',
            benefit_key: 'storage_quota_gb',
            benefit_value: '100',
            description: '存储配额',
            benefit_metadata: null
          },
          {
            benefit_type: 'feature',
            benefit_key: 'advanced_analytics',
            benefit_value: 'true',
            description: '高级分析',
            benefit_metadata: null
          }
        ],
        toJSON: function() { return this; }
      };

      const result = membershipTierService.formatTierWithBenefits(mockTier);

      expect(result.id).to.equal('1');
      expect(result.code).to.equal('pro');
      expect(result.benefits).to.be.an('object');
      expect(result.benefits.storage).to.be.an('array');
      expect(result.benefits.feature).to.be.an('array');
      expect(result.benefits.storage[0].key).to.equal('storage_quota_gb');
    });
  });
});
