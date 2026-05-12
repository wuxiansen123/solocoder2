const { expect } = require('chai');
const sinon = require('sinon');
const promotionService = require('../src/services/promotionService');
const { Promotion, PromotionRule, PromotionParticipation, User, UserSubscription } = require('../src/models');
const { cacheClient } = require('../src/config/redis');
const moment = require('moment');

describe('promotionService', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('createPromotion', () => {
    it('应该创建新的促销活动', async () => {
      const promotionData = {
        code: 'FLASH20',
        name: '闪购20%折扣',
        promotion_type: 'flash_sale',
        start_time: moment().add(1, 'hour').toDate(),
        end_time: moment().add(7, 'days').toDate(),
        discount_type: 'percentage',
        discount_percentage: 20
      };

      sandbox.stub(Promotion, 'findOne').resolves(null);
      sandbox.stub(Promotion, 'create').resolves({
        id: 'promo-1',
        ...promotionData,
        status: 'draft'
      });
      sandbox.stub(PromotionRule, 'bulkCreate').resolves([]);
      sandbox.stub(Promotion, 'findByPk').resolves({
        id: 'promo-1',
        ...promotionData,
        status: 'draft',
        toJSON: () => ({ id: 'promo-1', ...promotionData, status: 'draft' })
      });

      const result = await promotionService.createPromotion(promotionData, 'admin');

      expect(result.code).to.equal('FLASH20');
      expect(result.name).to.equal('闪购20%折扣');
      expect(result.promotion_type).to.equal('flash_sale');
    });

    it('应该在活动代码已存在时抛出错误', async () => {
      sandbox.stub(Promotion, 'findOne').resolves({ id: '1', code: 'FLASH20' });

      try {
        await promotionService.createPromotion({
          code: 'FLASH20',
          name: '测试',
          promotion_type: 'flash_sale',
          start_time: moment().add(1, 'hour').toDate(),
          end_time: moment().add(7, 'days').toDate(),
          discount_type: 'percentage',
          discount_percentage: 20
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('PROMOTION_CODE_DUPLICATE');
      }
    });
  });

  describe('evaluateRule', () => {
    it('应该验证新用户规则', async () => {
      const rule = {
        rule_type: 'new_user_only',
        rule_config: {},
        is_negative: false
      };

      sandbox.stub(UserSubscription, 'count').resolves(0);

      const result = await promotionService.evaluateRule(rule, 'user-1');

      expect(result.passed).to.be.true;
    });

    it('应该拒绝非新用户通过新用户规则', async () => {
      const rule = {
        rule_type: 'new_user_only',
        rule_config: {},
        is_negative: false
      };

      sandbox.stub(UserSubscription, 'count').resolves(2);

      const result = await promotionService.evaluateRule(rule, 'user-1');

      expect(result.passed).to.be.false;
    });

    it('应该验证等级限制规则', async () => {
      const rule = {
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['pro', 'enterprise'] },
        is_negative: false
      };

      sandbox.stub(User, 'findByPk').resolves({
        id: 'user-1',
        toJSON: () => ({ id: 'user-1', tier: 'pro' })
      });

      const result = await promotionService.evaluateRule(rule, 'user-1');

      expect(result.passed).to.be.true;
    });

    it('应该拒绝不在允许等级的用户', async () => {
      const rule = {
        rule_type: 'tier_restricted',
        rule_config: { allowedTiers: ['pro', 'enterprise'] },
        is_negative: false
      };

      sandbox.stub(User, 'findByPk').resolves({
        id: 'user-1',
        toJSON: () => ({ id: 'user-1', tier: 'free' })
      });

      const result = await promotionService.evaluateRule(rule, 'user-1');

      expect(result.passed).to.be.false;
    });

    it('应该验证首次购买规则', async () => {
      const rule = {
        rule_type: 'first_purchase',
        rule_config: {},
        is_negative: false
      };

      sandbox.stub(PromotionParticipation, 'count').resolves(0);

      const result = await promotionService.evaluateRule(rule, 'user-1', {
        promotionId: 'promo-1'
      });

      expect(result.passed).to.be.true;
    });
  });

  describe('applyPromotion', () => {
    it('应该应用固定金额折扣', async () => {
      const mockPromotion = {
        id: 'promo-1',
        status: 'active',
        start_time: moment().subtract(1, 'day').toDate(),
        end_time: moment().add(7, 'days').toDate(),
        discount_type: 'fixed',
        discount_value: 20,
        usage_count: 0,
        usage_limit: 0,
        per_user_limit: 1,
        rules: [],
        toJSON: function() { return this; }
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);
      sandbox.stub(PromotionParticipation, 'count').resolves(0);
      sandbox.stub(PromotionParticipation, 'create').resolves({
        id: 'participation-1',
        discount_applied: 20
      });
      sandbox.stub(Promotion, 'increment').resolves();

      const result = await promotionService.applyPromotion('promo-1', 'user-1', {
        orderAmount: 100
      });

      expect(result.discount_applied).to.equal(20);
      expect(result.final_amount).to.equal(80);
      expect(result.promotion_name).to.equal(mockPromotion.name);
    });

    it('应该应用百分比折扣', async () => {
      const mockPromotion = {
        id: 'promo-1',
        status: 'active',
        start_time: moment().subtract(1, 'day').toDate(),
        end_time: moment().add(7, 'days').toDate(),
        discount_type: 'percentage',
        discount_percentage: 15,
        maximum_discount: 100,
        usage_count: 0,
        usage_limit: 0,
        per_user_limit: 1,
        rules: [],
        toJSON: function() { return this; }
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);
      sandbox.stub(PromotionParticipation, 'count').resolves(0);
      sandbox.stub(PromotionParticipation, 'create').resolves({
        id: 'participation-1',
        discount_applied: 15
      });
      sandbox.stub(Promotion, 'increment').resolves();

      const result = await promotionService.applyPromotion('promo-1', 'user-1', {
        orderAmount: 100
      });

      expect(result.discount_applied).to.equal(15);
      expect(result.final_amount).to.equal(85);
    });

    it('应该在活动未激活时抛出错误', async () => {
      const mockPromotion = {
        id: 'promo-1',
        status: 'draft'
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);

      try {
        await promotionService.applyPromotion('promo-1', 'user-1', {
          orderAmount: 100
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('PROMOTION_NOT_ACTIVE');
      }
    });

    it('应该在活动未开始时抛出错误', async () => {
      const mockPromotion = {
        id: 'promo-1',
        status: 'active',
        start_time: moment().add(1, 'hour').toDate(),
        end_time: moment().add(7, 'days').toDate()
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);

      try {
        await promotionService.applyPromotion('promo-1', 'user-1', {
          orderAmount: 100
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('PROMOTION_NOT_STARTED');
      }
    });

    it('应该在活动已结束时抛出错误', async () => {
      const mockPromotion = {
        id: 'promo-1',
        status: 'active',
        start_time: moment().subtract(10, 'days').toDate(),
        end_time: moment().subtract(1, 'day').toDate()
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);

      try {
        await promotionService.applyPromotion('promo-1', 'user-1', {
          orderAmount: 100
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('PROMOTION_ENDED');
      }
    });
  });

  describe('getPromotionAnalytics', () => {
    it('应该返回活动分析数据', async () => {
      const mockPromotion = {
        id: 'promo-1',
        usage_limit: 100,
        usage_count: 30
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);
      sandbox.stub(PromotionParticipation, 'count').resolves(30);
      sandbox.stub(PromotionParticipation, 'sum').resolves(1500);
      sandbox.stub(PromotionParticipation, 'findAll').resolves([
        { created_at: moment().subtract(1, 'day').toDate(), discount_applied: 50 },
        { created_at: moment().subtract(2, 'days').toDate(), discount_applied: 30 }
      ]);

      const result = await promotionService.getPromotionAnalytics('promo-1');

      expect(result.participation_count).to.equal(30);
      expect(result.usage_rate).to.equal(30);
      expect(result.total_discount_amount).to.equal(1500);
    });
  });

  describe('startPromotion', () => {
    it('应该启动促销活动', async () => {
      const mockPromotion = {
        id: 'promo-1',
        status: 'draft',
        update: sinon.stub().resolves({ status: 'active' })
      };

      sandbox.stub(Promotion, 'findByPk').resolves(mockPromotion);

      const result = await promotionService.startPromotion('promo-1');

      expect(mockPromotion.update.calledOnce).to.be.true;
    });

    it('应该在已结束的活动上抛出错误', async () => {
      sandbox.stub(Promotion, 'findByPk').resolves({
        id: 'promo-1',
        status: 'ended'
      });

      try {
        await promotionService.startPromotion('promo-1');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('PROMOTION_ALREADY_ENDED');
      }
    });
  });
});
