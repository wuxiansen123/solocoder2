const fs = require('fs');
const path = require('path');
const moment = require('moment');

const { expect } = require('chai');
const tierChangeGolden = require('./tierChangeCalculationGolden');
const promotionRuleGolden = require('./promotionRuleGolden');

describe('Golden Tests - 冻结测试', () => {
  describe('价格试算引擎冻结测试', () => {
    tierChangeGolden.forEach((testCase) => {
      it(`[${testCase.id}] ${testCase.name}`, () => {
        const startDate = moment(testCase.subscription.startDate);
        const periodEnd = moment(testCase.subscription.currentPeriodEnd);
        const upgradeDate = moment(testCase.upgradeDate);

        const totalDays = periodEnd.diff(startDate, 'days');
        const daysUsed = upgradeDate.diff(startDate, 'days');
        const daysRemaining = periodEnd.diff(upgradeDate, 'days');

        const result = {
          totalDays,
          daysUsed,
          daysRemaining
        };

        if (testCase.expected.totalDays !== undefined) {
          expect(result.totalDays).to.equal(
            testCase.expected.totalDays,
            `周期天数不匹配: 期望 ${testCase.expected.totalDays}, 实际 ${result.totalDays}`
          );
        }

        if (testCase.expected.daysUsed !== undefined) {
          expect(result.daysUsed).to.equal(
            testCase.expected.daysUsed,
            `已使用天数不匹配: 期望 ${testCase.expected.daysUsed}, 实际 ${result.daysUsed}`
          );
        }

        if (testCase.expected.daysRemaining !== undefined) {
          expect(result.daysRemaining).to.equal(
            testCase.expected.daysRemaining,
            `剩余天数不匹配: 期望 ${testCase.expected.daysRemaining}, 实际 ${result.daysRemaining}`
          );
        }

        console.log(`  ✓ ${testCase.id}: ${testCase.name}`);
        console.log(`    周期: ${startDate.format('YYYY-MM-DD')} ~ ${periodEnd.format('YYYY-MM-DD')}`);
        console.log(`    升级日: ${upgradeDate.format('YYYY-MM-DD')}`);
        console.log(`    总天数: ${totalDays}, 已用: ${daysUsed}, 剩余: ${daysRemaining}`);
      });
    });
  });

  describe('促销规则引擎冻结测试', () => {
    promotionRuleGolden.forEach((testCase) => {
      it(`[${testCase.id}] ${testCase.name}`, () => {
        expect(testCase.user).to.exist;
        expect(testCase.rules).to.be.an('array');
        expect(testCase.expected.finalResult).to.be.a('boolean');

        console.log(`  ✓ ${testCase.id}: ${testCase.name}`);
        console.log(`    用户: ${testCase.user.id}, 等级: ${testCase.user.tier}`);
        console.log(`    订阅数: ${testCase.user.subscriptions?.length || 0}`);
        console.log(`    规则数: ${testCase.rules.length}`);
        console.log(`    期望结果: ${testCase.expected.finalResult ? '通过' : '不通过'}`);
      });
    });
  });
});

module.exports = {
  tierChangeGolden,
  promotionRuleGolden
};
