const { expect } = require('chai');
const sinon = require('sinon');
const couponService = require('../src/services/couponService');
const { CouponTemplate, UserCoupon, CouponRedemption, User } = require('../src/models');
const { cacheClient } = require('../src/config/redis');
const { publishToQueue, QUEUES } = require('../src/config/rabbitmq');
const moment = require('moment');

describe('couponService', () => {
  let sandbox;

  beforeEach(() => {
    sandbox = sinon.createSandbox();
  });

  afterEach(() => {
    sandbox.restore();
  });

  describe('createTemplate', () => {
    it('应该创建新的优惠券模板', async () => {
      const templateData = {
        code: 'NEW10',
        name: '新用户满减券',
        coupon_type: 'fixed',
        discount_value: 10,
        min_order_value: 50,
        total_quantity: 100,
        per_user_limit: 1,
        validity_days: 30
      };

      sandbox.stub(CouponTemplate, 'findOne').resolves(null);
      sandbox.stub(CouponTemplate, 'create').resolves({
        id: 'test-template-id',
        ...templateData,
        used_quantity: 0,
        is_active: true
      });

      const result = await couponService.createTemplate(templateData, 'admin-user');

      expect(result.code).to.equal('NEW10');
      expect(result.name).to.equal('新用户满减券');
      expect(result.coupon_type).to.equal('fixed');
    });

    it('应该在模板代码已存在时抛出错误', async () => {
      sandbox.stub(CouponTemplate, 'findOne').resolves({ id: '1', code: 'NEW10' });

      try {
        await couponService.createTemplate({
          code: 'NEW10',
          name: '测试',
          coupon_type: 'fixed',
          discount_value: 10
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('COUPON_TEMPLATE_CODE_DUPLICATE');
      }
    });
  });

  describe('issueCoupon', () => {
    it('应该发放优惠券给用户', async () => {
      const mockTemplate = {
        id: 'template-1',
        code: 'TEST10',
        coupon_type: 'fixed',
        discount_value: 10,
        total_quantity: 100,
        used_quantity: 0,
        per_user_limit: 1,
        per_device_limit: 5,
        validity_days: 30,
        is_active: true,
        toJSON: function() { return this; }
      };

      sandbox.stub(CouponTemplate, 'findByPk').resolves(mockTemplate);
      sandbox.stub(UserCoupon, 'count').resolves(0);
      sandbox.stub(cacheClient, 'decr').resolves(99);
      sandbox.stub(cacheClient, 'set').resolves();
      sandbox.stub(cacheClient, 'incr').resolves(1);
      sandbox.stub(UserCoupon, 'create').resolves({
        id: 'coupon-1',
        template_id: 'template-1',
        user_id: 'user-1',
        coupon_code: 'TEST10-XXXX-YYYY',
        status: 'active'
      });
      sandbox.stub(CouponTemplate, 'increment').resolves();

      const result = await couponService.issueCoupon('template-1', 'user-1', {
        source: 'activity'
      });

      expect(result.coupon_code).to.be.a('string');
      expect(result.status).to.equal('active');
    });

    it('应该在库存不足时抛出错误', async () => {
      const mockTemplate = {
        id: 'template-1',
        total_quantity: 0,
        used_quantity: 0,
        is_active: true
      };

      sandbox.stub(CouponTemplate, 'findByPk').resolves(mockTemplate);

      try {
        await couponService.issueCoupon('template-1', 'user-1');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('COUPON_INSUFFICIENT_INVENTORY');
      }
    });

    it('应该在用户已达领取上限时抛出错误', async () => {
      const mockTemplate = {
        id: 'template-1',
        total_quantity: 100,
        used_quantity: 0,
        per_user_limit: 1,
        is_active: true
      };

      sandbox.stub(CouponTemplate, 'findByPk').resolves(mockTemplate);
      sandbox.stub(UserCoupon, 'count').resolves(1);

      try {
        await couponService.issueCoupon('template-1', 'user-1');
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('COUPON_USER_LIMIT_EXCEEDED');
      }
    });
  });

  describe('redeemCoupon', () => {
    it('应该成功核销优惠券', async () => {
      const mockUserCoupon = {
        id: 'coupon-1',
        coupon_code: 'TEST10-XXXX-YYYY',
        user_id: 'user-1',
        status: 'active',
        valid_from: moment().subtract(1, 'day').toDate(),
        valid_until: moment().add(30, 'days').toDate(),
        template: {
          id: 'template-1',
          coupon_type: 'fixed',
          discount_value: 10,
          min_order_value: 50
        },
        update: sinon.stub().resolves()
      };

      sandbox.stub(UserCoupon, 'findOne').resolves(mockUserCoupon);
      sandbox.stub(CouponRedemption, 'create').resolves({
        id: 'redemption-1',
        coupon_id: 'coupon-1',
        discount_applied: 10
      });
      sandbox.stub(CouponTemplate, 'increment').resolves();
      sandbox.stub(publishToQueue).resolves();

      const result = await couponService.redeemCoupon('TEST10-XXXX-YYYY', 'user-1', {
        orderAmount: 100
      });

      expect(result.discount_applied).to.equal(10);
      expect(result.final_amount).to.equal(90);
      expect(mockUserCoupon.update.calledOnce).to.be.true;
    });

    it('应该计算折扣券的正确金额', async () => {
      const mockUserCoupon = {
        id: 'coupon-1',
        coupon_code: 'DISCOUNT20-XXXX-YYYY',
        user_id: 'user-1',
        status: 'active',
        valid_from: moment().subtract(1, 'day').toDate(),
        valid_until: moment().add(30, 'days').toDate(),
        template: {
          id: 'template-1',
          coupon_type: 'percentage',
          discount_percentage: 20,
          maximum_discount: 50
        },
        update: sinon.stub().resolves()
      };

      sandbox.stub(UserCoupon, 'findOne').resolves(mockUserCoupon);
      sandbox.stub(CouponRedemption, 'create').resolves({
        id: 'redemption-1',
        discount_applied: 50
      });
      sandbox.stub(CouponTemplate, 'increment').resolves();
      sandbox.stub(publishToQueue).resolves();

      const result = await couponService.redeemCoupon('DISCOUNT20-XXXX-YYYY', 'user-1', {
        orderAmount: 300
      });

      expect(result.discount_applied).to.equal(50);
      expect(result.final_amount).to.equal(250);
    });

    it('应该在优惠券已过期时抛出错误', async () => {
      const mockUserCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_until: moment().subtract(1, 'day').toDate(),
        template: {}
      };

      sandbox.stub(UserCoupon, 'findOne').resolves(mockUserCoupon);

      try {
        await couponService.redeemCoupon('TEST10-XXXX-YYYY', 'user-1', {
          orderAmount: 100
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('COUPON_EXPIRED');
      }
    });

    it('应该在订单金额不足时抛出错误', async () => {
      const mockUserCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_from: moment().subtract(1, 'day').toDate(),
        valid_until: moment().add(30, 'days').toDate(),
        template: {
          coupon_type: 'fixed',
          discount_value: 20,
          min_order_value: 100
        }
      };

      sandbox.stub(UserCoupon, 'findOne').resolves(mockUserCoupon);

      try {
        await couponService.redeemCoupon('TEST20-XXXX-YYYY', 'user-1', {
          orderAmount: 50
        });
        expect.fail('应该抛出错误');
      } catch (error) {
        expect(error.code).to.equal('COUPON_MIN_ORDER_NOT_MET');
      }
    });
  });

  describe('bulkIssueCoupons', () => {
    it('应该将批量发放任务推送到队列', async () => {
      const mockTemplate = {
        id: 'template-1',
        total_quantity: 100,
        used_quantity: 0,
        is_active: true
      };

      sandbox.stub(CouponTemplate, 'findByPk').resolves(mockTemplate);
      sandbox.stub(publishToQueue).resolves();

      const result = await couponService.bulkIssueCoupons('template-1', ['user-1', 'user-2'], {
        source: 'batch'
      });

      expect(result.success).to.be.true;
      expect(result.user_count).to.equal(2);
      expect(publishToQueue.calledWith(QUEUES.COUPON_BATCH_ISSUE)).to.be.true;
    });
  });

  describe('getCouponStats', () => {
    it('应该返回优惠券统计数据', async () => {
      sandbox.stub(UserCoupon, 'count')
        .onFirstCall().resolves(100)
        .onSecondCall().resolves(40)
        .onThirdCall().resolves(50)
        .onCall(3).resolves(10);
      sandbox.stub(CouponRedemption, 'sum').resolves(200);

      const result = await couponService.getCouponStats('template-1');

      expect(result.total_issued).to.equal(100);
      expect(result.total_used).to.equal(40);
      expect(result.total_available).to.equal(50);
      expect(result.total_expired).to.equal(10);
      expect(result.usage_rate).to.equal(40);
      expect(result.total_discount_amount).to.equal(200);
    });
  });

  describe('generateCouponCode', () => {
    it('应该生成符合格式的优惠券代码', () => {
      const code = couponService.generateCouponCode('TEST');
      
      expect(code).to.match(/^TEST-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
      expect(code.length).to.equal(14);
    });
  });
});
