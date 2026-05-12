const { expect } = require('chai');
const CouponEngine = require('../../src/engines/couponEngine');

describe('CouponEngine - 优惠券引擎测试', () => {
  let engine;

  beforeEach(() => {
    engine = new CouponEngine();
  });

  describe('优惠券代码生成', () => {
    it('应该生成带前缀的优惠券代码', () => {
      const code = engine.generateCouponCode('TEST');

      expect(code).to.exist;
      expect(code).to.match(/^TEST-/);
      expect(code.length).to.be.greaterThan(5);
    });

    it('应该生成不带前缀的优惠券代码', () => {
      const code = engine.generateCouponCode('');

      expect(code).to.exist;
      expect(code).to.not.match(/^-/);
    });

    it('应该生成分段格式的代码', () => {
      const code = engine.generateCouponCode('TEST', { segments: true });

      expect(code).to.exist;
      expect(code).to.match(/TEST-[A-Z0-9]{4}-[A-Z0-9]{4}/);
    });

    it('应该生成指定长度的代码', () => {
      const code = engine.generateCouponCode('SHORT', { length: 4, segments: false });

      expect(code).to.equal('SHORT-XXXX'.replace(/X/g, () => 'A').slice(0, 10));
    });
  });

  describe('优惠券验证', () => {
    it('应该验证有效的优惠券', () => {
      const userCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_from: new Date('2024-01-01'),
        valid_until: new Date('2024-12-31')
      };

      const result = engine.validateCouponForUse(userCoupon);

      expect(result.valid).to.be.true;
      expect(result.errors).to.have.lengthOf(0);
    });

    it('应该拒绝已使用的优惠券', () => {
      const userCoupon = {
        id: 'coupon-1',
        status: 'used',
        valid_from: new Date('2024-01-01'),
        valid_until: new Date('2024-12-31')
      };

      const result = engine.validateCouponForUse(userCoupon);

      expect(result.valid).to.be.false;
      expect(result.errors).to.include('COUPON_ALREADY_USED');
    });

    it('应该拒绝已过期的优惠券', () => {
      const userCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_from: new Date('2024-01-01'),
        valid_until: new Date('2024-01-01')
      };

      const result = engine.validateCouponForUse(userCoupon);

      expect(result.valid).to.be.false;
      expect(result.errors).to.include('COUPON_EXPIRED');
    });

    it('应该拒绝已撤销的优惠券', () => {
      const userCoupon = {
        id: 'coupon-1',
        status: 'revoked',
        valid_from: new Date('2024-01-01'),
        valid_until: new Date('2024-12-31')
      };

      const result = engine.validateCouponForUse(userCoupon);

      expect(result.valid).to.be.false;
      expect(result.errors).to.include('COUPON_REVOKED');
    });

    it('应该拒绝未生效的优惠券', () => {
      const futureDate = new Date();
      futureDate.setFullYear(futureDate.getFullYear() + 1);

      const userCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_from: futureDate,
        valid_until: new Date('2025-12-31')
      };

      const result = engine.validateCouponForUse(userCoupon);

      expect(result.valid).to.be.false;
      expect(result.errors).to.include('COUPON_NOT_YET_VALID');
    });

    it('应该拒绝订单金额未达最低要求', () => {
      const userCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_from: new Date('2024-01-01'),
        valid_until: new Date('2024-12-31')
      };

      const template = {
        coupon_type: 'fixed',
        discount_value: 10,
        min_order_value: 100
      };

      const result = engine.validateCouponForUse(userCoupon, template, {
        orderAmount: 50
      });

      expect(result.valid).to.be.false;
      expect(result.errors).to.include('MIN_ORDER_VALUE_NOT_MET');
    });

    it('应该接受订单金额达到最低要求', () => {
      const userCoupon = {
        id: 'coupon-1',
        status: 'active',
        valid_from: new Date('2024-01-01'),
        valid_until: new Date('2024-12-31')
      };

      const template = {
        coupon_type: 'fixed',
        discount_value: 10,
        min_order_value: 50
      };

      const result = engine.validateCouponForUse(userCoupon, template, {
        orderAmount: 100
      });

      expect(result.valid).to.be.true;
    });
  });

  describe('折扣计算', () => {
    it('应该计算固定金额折扣', () => {
      const template = {
        coupon_type: 'fixed',
        discount_value: 20
      };

      const result = engine.calculateDiscount(template, 100);

      expect(result.discountAmount).to.equal(20);
      expect(result.finalAmount).to.equal(80);
      expect(result.originalAmount).to.equal(100);
    });

    it('应该计算百分比折扣', () => {
      const template = {
        coupon_type: 'percentage',
        discount_percentage: 15
      };

      const result = engine.calculateDiscount(template, 200);

      expect(result.discountAmount).to.equal(30);
      expect(result.finalAmount).to.equal(170);
    });

    it('应该限制百分比折扣的最大金额', () => {
      const template = {
        coupon_type: 'percentage',
        discount_percentage: 50,
        maximum_discount: 50
      };

      const result = engine.calculateDiscount(template, 200);

      expect(result.discountAmount).to.equal(50);
      expect(result.finalAmount).to.equal(150);
    });

    it('应该计算体验券全额折扣', () => {
      const template = {
        coupon_type: 'free_trial'
      };

      const result = engine.calculateDiscount(template, 100);

      expect(result.discountAmount).to.equal(100);
      expect(result.finalAmount).to.equal(0);
    });

    it('应该确保折扣不超过订单金额', () => {
      const template = {
        coupon_type: 'fixed',
        discount_value: 200
      };

      const result = engine.calculateDiscount(template, 100);

      expect(result.discountAmount).to.equal(100);
      expect(result.finalAmount).to.equal(0);
    });
  });

  describe('事件创建', () => {
    it('应该创建优惠券领取事件', () => {
      const coupon = {
        id: 'coupon-1',
        coupon_code: 'TEST-XXXX-YYYY',
        user_id: 'user-1'
      };

      const event = engine.createEvent(coupon, 'issued', { source: 'activity' });

      expect(event.id).to.exist;
      expect(event.couponId).to.equal('coupon-1');
      expect(event.couponCode).to.equal('TEST-XXXX-YYYY');
      expect(event.eventType).to.equal('issued');
      expect(event.userId).to.equal('user-1');
      expect(event.timestamp).to.exist;
    });

    it('应该创建优惠券核销事件', () => {
      const coupon = {
        id: 'coupon-2',
        coupon_code: 'REDEEM-XXXX-YYYY'
      };

      const event = engine.createEvent(coupon, 'redeemed', {
        orderId: 'order-1',
        discountAmount: 50
      });

      expect(event.eventType).to.equal('redeemed');
      expect(event.data.orderId).to.equal('order-1');
      expect(event.data.discountAmount).to.equal(50);
    });
  });

  describe('Redis 键生成', () => {
    it('应该生成库存键', () => {
      const key = CouponEngine.getInventoryKey('template-1');
      expect(key).to.equal('coupon:inventory:template-1');
    });

    it('应该生成用户限制键', () => {
      const key = CouponEngine.getUserLimitKey('template-1', 'user-1');
      expect(key).to.equal('coupon:user_limit:template-1:user-1');
    });

    it('应该生成设备限制键', () => {
      const key = CouponEngine.getDeviceLimitKey('template-1', 'device-1');
      expect(key).to.equal('coupon:device_limit:template-1:device-1');
    });

    it('应该生成锁定键', () => {
      const key = CouponEngine.getLockKey('coupon-1');
      expect(key).to.equal('coupon:lock:coupon-1');
    });
  });

  describe('常量导出', () => {
    it('应该导出状态常量', () => {
      expect(CouponEngine.STATUS.ACTIVE).to.equal('active');
      expect(CouponEngine.STATUS.USED).to.equal('used');
      expect(CouponEngine.STATUS.EXPIRED).to.equal('expired');
      expect(CouponEngine.STATUS.LOCKED).to.equal('locked');
      expect(CouponEngine.STATUS.REVOKED).to.equal('revoked');
    });

    it('应该导出事件类型常量', () => {
      expect(CouponEngine.EVENT_TYPES.ISSUED).to.equal('issued');
      expect(CouponEngine.EVENT_TYPES.REDEEMED).to.equal('redeemed');
      expect(CouponEngine.EVENT_TYPES.EXPIRED).to.equal('expired');
      expect(CouponEngine.EVENT_TYPES.LOCKED).to.equal('locked');
    });
  });

  describe('Lua 脚本导出', () => {
    it('应该导出库存扣减脚本', () => {
      expect(CouponEngine.LUA_INVENTORY_SCRIPT).to.exist;
      expect(CouponEngine.LUA_INVENTORY_SCRIPT).to.include('redis.call("DECR"');
    });

    it('应该导出锁定脚本', () => {
      expect(CouponEngine.LUA_LOCK_COUPON_SCRIPT).to.exist;
      expect(CouponEngine.LUA_LOCK_COUPON_SCRIPT).to.include('coupon:lock:');
    });

    it('应该导出释放锁定脚本', () => {
      expect(CouponEngine.LUA_RELEASE_LOCK_SCRIPT).to.exist;
      expect(CouponEngine.LUA_RELEASE_LOCK_SCRIPT).to.include('redis.call("DEL"');
    });
  });
});
