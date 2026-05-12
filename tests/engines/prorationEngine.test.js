const { expect } = require('chai');
const moment = require('moment');
const ProrationEngine = require('../../src/engines/prorationEngine');

describe('ProrationEngine - 价格试算引擎边界测试', () => {
  let engine;

  beforeEach(() => {
    engine = new ProrationEngine({ precision: 6, rounding: 2 });
  });

  describe('基础日期计算', () => {
    it('应该正确计算月度周期天数', () => {
      const start = moment('2024, 0, 1);
      const end = moment('2024, 1, 1);
      const days = engine.calculateDays(start, end);
      
      expect(days).to.equal(31);
    });

    it('应该正确计算闰年2月边界', () => {
      const start = moment('2024, 1, 29);
      const end = moment('2024, 2, 31);
      const days = engine.calculateDays(start, end);
      
      expect(days).to.equal(31);
    });

    it('应该正确计算非闰年2月边界', () => {
      const start = moment('2023, 1, 28);
      const end = moment('2023, 2, 28);
      const days = engine.calculateDays(start, end);
      
      expect(days).to.equal(28);
    });

    it('应该正确计算3月31到4月30日', () => {
      const start = moment('2024, 2, 31);
      const end = moment('2024, 3, 30);
      const days = engine.calculateDays(start, end);
      
      expect(days).to.equal(30);
    });

    it('应该正确计算跨年周期', () => {
      const start = moment('2024, 11, 1);
      const end = moment('2025, 0, 1);
      const days = engine.calculateDays(start, end);
      
      expect(days).to.equal(31);
    });
  });

  describe('按比例计算 - 升级场景', () => {
    it('应该正确计算立即生效升级费用', () => {
      const subscription = {
        start_date: moment('2024-01-01').toDate(),
        current_period_end: moment('2024-02-01').toDate(),
        unit_price: 99,
        quantity: 1
      };

      const newPlan = { price: 199 };
      const upgradeDate = moment('2024-01-11');

      const result = engine.calculateProration(subscription, newPlan, 'immediate', { now: upgradeDate });

      expect(result.isUpgrade).to.be.true;
      expect(result.daysUsed).to.equal(10);
      expect(result.daysRemaining).to.equal(21);
      expect(result.totalDays).to.equal(31);
      expect(result.additionalCharge).to.be.greaterThan(0);
      expect(result.refundAmount).to.equal(0);
    });

    it('应该正确计算下周期生效升级费用', () => {
      const subscription = {
        start_date: moment('2024-01-01').toDate(),
        current_period_end: moment('2024-02-01').toDate(),
        unit_price: 99,
        quantity: 1
      };

      const newPlan = { price: 199 };

      const result = engine.calculateProration(subscription, newPlan, 'next_cycle');

      expect(result.isUpgrade).to.be.true;
      expect(result.prorationRatio).to.equal('0.000000');
      expect(result.oldRemainingValue).to.equal(0);
      expect(result.newProrationCost).to.equal(0);
      expect(result.additionalCharge).to.equal(199);
    });
  });

  describe('按比例计算 - 降级场景', () => {
    it('应该正确计算立即生效降级退款', () => {
      const subscription = {
        start_date: moment('2024-01-01').toDate(),
        current_period_end: moment('2024-02-01').toDate(),
        unit_price: 199,
        quantity: 1
      };

      const newPlan = { price: 99 };
      const upgradeDate = moment('2024-01-11');

      const result = engine.calculateProration(subscription, newPlan, 'immediate', { now: upgradeDate });

      expect(result.isDowngrade).to.be.true;
      expect(result.additionalCharge).to.equal(0);
      expect(result.refundAmount).to.be.greaterThan(0);
    });
  });

  describe('边界条件测试', () => {
    it('应该正确处理闰年2月29日升级', () => {
      const subscription = {
        start_date: moment('2024-02-29').toDate(),
        current_period_end: moment('2024-03-31').toDate(),
        unit_price: 99,
        quantity: 1
      };

      const newPlan = { price: 199 };
      const upgradeDate = moment('2024-03-15');

      const result = engine.calculateProration(subscription, newPlan, 'immediate', { now: upgradeDate });

      expect(result.totalDays).to.equal(31);
      expect(result.daysUsed).to.equal(15);
      expect(result.daysRemaining).to.equal(16);
    });

    it('应该正确处理跨年12月31日升级', () => {
      const subscription = {
        start_date: moment('2024-12-01').toDate(),
        current_period_end: moment('2025-01-01').toDate(),
        unit_price: 100,
        quantity: 1
      };

      const newPlan = { price: 200 };
      const upgradeDate = moment('2024-12-31');

      const result = engine.calculateProration(subscription, newPlan, 'immediate', { now: upgradeDate });

      expect(result.totalDays).to.equal(31);
      expect(result.daysUsed).to.equal(30);
      expect(result.daysRemaining).to.equal(1);
    });

    it('应该正确处理3月31到4月30日周期', () => {
      const subscription = {
        start_date: moment('2024-03-31').toDate(),
        current_period_end: moment('2024-04-30').toDate(),
        unit_price: 150,
        quantity: 1
      };

      const newPlan = { price: 300 };
      const upgradeDate = moment('2024-04-15');

      const result = engine.calculateProration(subscription, newPlan, 'immediate', { now: upgradeDate });

      expect(result.totalDays).to.equal(30);
      expect(result.daysUsed).to.equal(15);
      expect(result.daysRemaining).to.equal(15);
    });
  });

  describe('计算日志', () => {
    it('应该生成完整的计算日志', () => {
      const subscription = {
        start_date: moment('2024-01-01').toDate(),
        current_period_end: moment('2024-02-01').toDate(),
        unit_price: 99,
        quantity: 1
      };

      const newPlan = { price: 199 };

      const result = engine.calculateProration(subscription, newPlan, 'immediate');

      expect(result.calculations).to.be.an('array');
      expect(result.calculations.length).to.be.greaterThan(0);
      expect(result.calculationId).to.exist;
      expect(result.timestamp).to.exist;
    });
  });

  describe('缓存键生成', () => {
    it('应该生成相同条件的相同缓存键', () => {
      const key1 = engine.generateCacheKey('user-1', 'plan-1', 'immediate');
      const key2 = engine.generateCacheKey('user-1', 'plan-1', 'immediate');

      expect(key1).to.equal(key2);
    });

    it('应该生成不同条件的不同缓存键', () => {
      const key1 = engine.generateCacheKey('user-1', 'plan-1', 'immediate');
      const key2 = engine.generateCacheKey('user-1', 'plan-1', 'next_cycle');

      expect(key1).to.not.equal(key2);
    });
  });
});
