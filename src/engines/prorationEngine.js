const moment = require('moment');
const crypto = require('crypto');

const PRECISION = 6;
const ROUNDING = 2;

class ProrationEngine {
  constructor(options = {}) {
    this.precision = options.precision || PRECISION;
    this.rounding = options.rounding || ROUNDING;
  }

  calculateDays(startDate, endDate) {
    const start = moment(startDate).startOf('day');
    const end = moment(endDate).startOf('day');
    const days = end.diff(start, 'days');
    return Math.max(0, days);
  }

  calculateProration(subscription, newPlan, effectiveStrategy, options = {}) {
    const now = options.now || moment();

    const result = {
      isUpgrade: null,
      isDowngrade: null,
      isSidegrade: null,
      daysUsed: 0,
      daysRemaining: 0,
      totalDays: 0,
      prorationRatio: '0.000000',
      oldUsedValue: 0,
      oldRemainingValue: 0,
      newProrationCost: 0,
      additionalCharge: 0,
      refundAmount: 0,
      totalAmount: 0,
      effectiveStrategy,
      calculations: [],
      metadata: {}
    };

    const startDate = moment(subscription.start_date || subscription.startDate);
    const periodEnd = moment(subscription.current_period_end || subscription.currentPeriodEnd);
    const upgradeDate = moment(now).startOf('day');

    result.totalDays = this.calculateDays(startDate, periodEnd);
    result.daysUsed = this.calculateDays(startDate, upgradeDate);
    result.daysRemaining = this.calculateDays(upgradeDate, periodEnd);

    result.metadata = {
      startDate: startDate.format('YYYY-MM-DD'),
      periodEnd: periodEnd.format('YYYY-MM-DD'),
      upgradeDate: upgradeDate.format('YYYY-MM-DD'),
      isLeapYear: moment(startDate).isLeapYear(),
      startMonthDays: moment(startDate).daysInMonth(),
      periodEndMonthDays: moment(periodEnd).daysInMonth(),
      startDayOfMonth: startDate.date(),
      periodEndDayOfMonth: periodEnd.date()
    };

    result.calculations.push({
      step: '日期计算',
      description: `计算周期天数: ${startDate.format('YYYY-MM-DD')} ~ ${periodEnd.format('YYYY-MM-DD')}`,
      totalDays: result.totalDays,
      daysUsed: result.daysUsed,
      daysRemaining: result.daysRemaining
    });

    const oldPlanPrice = subscription.unit_price || (subscription.plan && subscription.plan.price) || 0;
    const newPlanPrice = newPlan.price || 0;
    const quantity = subscription.quantity || 1;

    result.metadata.oldPlanPrice = oldPlanPrice;
    result.metadata.newPlanPrice = newPlanPrice;
    result.metadata.quantity = quantity;

    result.isUpgrade = newPlanPrice > oldPlanPrice;
    result.isDowngrade = newPlanPrice < oldPlanPrice;
    result.isSidegrade = newPlanPrice === oldPlanPrice;

    result.calculations.push({
      step: '升降级判定',
      description: `对比新旧价格: ${oldPlanPrice} -> ${newPlanPrice}`,
      oldPlanPrice,
      newPlanPrice,
      isUpgrade: result.isUpgrade,
      isDowngrade: result.isDowngrade,
      isSidegrade: result.isSidegrade
    });

    if (effectiveStrategy === 'next_cycle') {
      result.prorationRatio = '0.000000';
      result.oldUsedValue = oldPlanPrice;
      result.oldRemainingValue = 0;
      result.newProrationCost = 0;
      result.additionalCharge = newPlanPrice * quantity;
      result.refundAmount = 0;
      result.totalAmount = newPlanPrice * quantity;

      result.calculations.push({
        step: '下周期生效计算',
        description: '下周期生效，无按比例计算',
        prorationRatio: result.prorationRatio,
        additionalCharge: result.additionalCharge,
        refundAmount: result.refundAmount,
        totalAmount: result.totalAmount
      });

      return this.finalizeResult(result);
    }

    if (result.totalDays > 0) {
      const ratio = result.daysRemaining / result.totalDays;
      result.prorationRatio = ratio.toFixed(this.precision);

      result.calculations.push({
        step: '按比例计算',
        description: `剩余天数比例 = ${result.daysRemaining} / ${result.totalDays} = ${result.prorationRatio}`,
        ratio,
        prorationRatio: result.prorationRatio
      });
    }

    result.oldRemainingValue = this.round(oldPlanPrice * ratio(result.prorationRatio) * quantity);
    result.oldUsedValue = this.round(oldPlanPrice * (1 - ratio(result.prorationRatio)) * quantity);

    result.newProrationCost = this.round(newPlanPrice * ratio(result.prorationRatio) * quantity);

    result.calculations.push({
      step: '价值计算',
      description: `旧计划剩余价值 = ${oldPlanPrice} * ${result.prorationRatio} = ${result.oldRemainingValue}`,
      oldPlanPrice,
      newPlanPrice,
      oldRemainingValue: result.oldRemainingValue,
      newProrationCost: result.newProrationCost
    });

    if (result.isUpgrade) {
      result.additionalCharge = this.round(result.newProrationCost - result.oldRemainingValue);
      result.additionalCharge = Math.max(0, result.additionalCharge);
      result.refundAmount = 0;
      result.totalAmount = result.additionalCharge;

      result.calculations.push({
        step: '升级费用计算',
        description: `补差价 = 新计划剩余价值(${result.newProrationCost}) - 旧计划剩余价值(${result.oldRemainingValue})`,
        newProrationCost: result.newProrationCost,
        oldRemainingValue: result.oldRemainingValue,
        additionalCharge: result.additionalCharge,
        totalAmount: result.totalAmount
      });
    } else if (result.isDowngrade) {
      result.additionalCharge = 0;
      result.refundAmount = this.round(result.oldRemainingValue - result.newProrationCost);
      result.refundAmount = Math.max(0, result.refundAmount);
      result.totalAmount = -result.refundAmount;

      result.calculations.push({
        step: '降级退款计算',
        description: `退款 = 旧计划剩余价值(${result.oldRemainingValue}) - 新计划剩余价值(${result.newProrationCost})`,
        oldRemainingValue: result.oldRemainingValue,
        newProrationCost: result.newProrationCost,
        refundAmount: result.refundAmount,
        totalAmount: result.totalAmount
      });
    } else {
      result.additionalCharge = 0;
      result.refundAmount = 0;
      result.totalAmount = 0;

      result.calculations.push({
        step: '同级变更计算',
        description: '价格相同，无费用变更',
        additionalCharge: 0,
        refundAmount: 0,
        totalAmount: 0
      });
    }

    return this.finalizeResult(result);
  }

  round(value) {
    return Math.round(value * Math.pow(10, this.rounding)) / Math.pow(10, this.rounding);
  }

  finalizeResult(result) {
    result.calculationId = crypto.randomUUID();
    result.timestamp = moment().toISOString();
    return result;
  }

  generateCacheKey(userId, newPlanId, effectiveStrategy, additional = {}) {
    const parts = [
      'proration',
      userId,
      newPlanId,
      effectiveStrategy,
      JSON.stringify(additional)
    ];
    return crypto.createHash('md5').update(parts.join(':')).digest('hex');
  }

  static createCalculationLog(input, output, durationMs) {
    return {
      id: crypto.randomUUID(),
      timestamp: moment().toISOString(),
      durationMs,
      input: JSON.stringify(input),
      output: JSON.stringify(output),
      hash: crypto.createHash('sha256').update(JSON.stringify(output)).digest('hex')
    };
  }
}

function ratio(ratioStr) {
  return parseFloat(ratioStr) || 0;
}

const instance = new ProrationEngine();

module.exports = ProrationEngine;
module.exports.default = instance;
module.exports.ratio = ratio;
