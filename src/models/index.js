const User = require('./User');
const MembershipTier = require('./MembershipTier');
const MembershipTierBenefit = require('./MembershipTierBenefit');
const SubscriptionPlan = require('./SubscriptionPlan');
const UserSubscription = require('./UserSubscription');
const SubscriptionChange = require('./SubscriptionChange');
const Invoice = require('./Invoice');
const InvoiceItem = require('./InvoiceItem');
const Payment = require('./Payment');

const CouponTemplate = require('./CouponTemplate');
const UserCoupon = require('./UserCoupon');
const CouponRedemption = require('./CouponRedemption');
const Promotion = require('./Promotion');
const PromotionRule = require('./PromotionRule');
const PromotionParticipation = require('./PromotionParticipation');
const DynamicPricingRule = require('./DynamicPricingRule');
const UpgradeRecommendation = require('./UpgradeRecommendation');
const TierChangeCalculation = require('./TierChangeCalculation');

MembershipTier.hasMany(MembershipTierBenefit, {
  foreignKey: 'tier_id',
  as: 'benefits'
});
MembershipTierBenefit.belongsTo(MembershipTier, {
  foreignKey: 'tier_id',
  as: 'tier'
});

MembershipTier.hasMany(SubscriptionPlan, {
  foreignKey: 'tier_id',
  as: 'plans'
});
SubscriptionPlan.belongsTo(MembershipTier, {
  foreignKey: 'tier_id',
  as: 'tier'
});

User.hasMany(UserSubscription, {
  foreignKey: 'user_id',
  as: 'subscriptions'
});
UserSubscription.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

SubscriptionPlan.hasMany(UserSubscription, {
  foreignKey: 'plan_id',
  as: 'subscriptions'
});
UserSubscription.belongsTo(SubscriptionPlan, {
  foreignKey: 'plan_id',
  as: 'plan'
});

MembershipTier.hasMany(UserSubscription, {
  foreignKey: 'tier_id',
  as: 'tier_subscriptions'
});
UserSubscription.belongsTo(MembershipTier, {
  foreignKey: 'tier_id',
  as: 'tier'
});

UserSubscription.hasMany(SubscriptionChange, {
  foreignKey: 'subscription_id',
  as: 'changes'
});
SubscriptionChange.belongsTo(UserSubscription, {
  foreignKey: 'subscription_id',
  as: 'subscription'
});

User.hasMany(SubscriptionChange, {
  foreignKey: 'user_id',
  as: 'subscription_changes'
});
SubscriptionChange.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

User.hasMany(Invoice, {
  foreignKey: 'user_id',
  as: 'invoices'
});
Invoice.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

UserSubscription.hasMany(Invoice, {
  foreignKey: 'subscription_id',
  as: 'invoices'
});
Invoice.belongsTo(UserSubscription, {
  foreignKey: 'subscription_id',
  as: 'subscription'
});

User.hasMany(Payment, {
  foreignKey: 'user_id',
  as: 'payments'
});
Payment.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

Invoice.hasMany(InvoiceItem, {
  foreignKey: 'invoice_id',
  as: 'invoice_items'
});
InvoiceItem.belongsTo(Invoice, {
  foreignKey: 'invoice_id',
  as: 'invoice'
});

Invoice.hasMany(Payment, {
  foreignKey: 'invoice_id',
  as: 'payments'
});
Payment.belongsTo(Invoice, {
  foreignKey: 'invoice_id',
  as: 'invoice'
});

SubscriptionChange.belongsTo(SubscriptionPlan, {
  foreignKey: 'old_plan_id',
  as: 'old_plan'
});
SubscriptionChange.belongsTo(SubscriptionPlan, {
  foreignKey: 'new_plan_id',
  as: 'new_plan'
});

CouponTemplate.hasMany(UserCoupon, {
  foreignKey: 'template_id',
  as: 'user_coupons'
});
UserCoupon.belongsTo(CouponTemplate, {
  foreignKey: 'template_id',
  as: 'template'
});

User.hasMany(UserCoupon, {
  foreignKey: 'user_id',
  as: 'user_coupons'
});
UserCoupon.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

UserCoupon.hasMany(CouponRedemption, {
  foreignKey: 'coupon_id',
  as: 'redemptions'
});
CouponRedemption.belongsTo(UserCoupon, {
  foreignKey: 'coupon_id',
  as: 'coupon'
});

User.hasMany(CouponRedemption, {
  foreignKey: 'user_id',
  as: 'coupon_redemptions'
});
CouponRedemption.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

CouponTemplate.hasMany(CouponRedemption, {
  foreignKey: 'template_id',
  as: 'redemptions'
});
CouponRedemption.belongsTo(CouponTemplate, {
  foreignKey: 'template_id',
  as: 'template'
});

Promotion.hasMany(PromotionRule, {
  foreignKey: 'promotion_id',
  as: 'rules'
});
PromotionRule.belongsTo(Promotion, {
  foreignKey: 'promotion_id',
  as: 'promotion'
});

Promotion.hasMany(PromotionParticipation, {
  foreignKey: 'promotion_id',
  as: 'participations'
});
PromotionParticipation.belongsTo(Promotion, {
  foreignKey: 'promotion_id',
  as: 'promotion'
});

User.hasMany(PromotionParticipation, {
  foreignKey: 'user_id',
  as: 'promotion_participations'
});
PromotionParticipation.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

User.hasMany(UpgradeRecommendation, {
  foreignKey: 'user_id',
  as: 'upgrade_recommendations'
});
UpgradeRecommendation.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

UpgradeRecommendation.belongsTo(UserSubscription, {
  foreignKey: 'current_subscription_id',
  as: 'current_subscription'
});

UpgradeRecommendation.belongsTo(SubscriptionPlan, {
  foreignKey: 'recommended_plan_id',
  as: 'recommended_plan'
});

UpgradeRecommendation.belongsTo(MembershipTier, {
  foreignKey: 'recommended_tier_id',
  as: 'recommended_tier'
});

User.hasMany(TierChangeCalculation, {
  foreignKey: 'user_id',
  as: 'tier_change_calculations'
});
TierChangeCalculation.belongsTo(User, {
  foreignKey: 'user_id',
  as: 'user'
});

TierChangeCalculation.belongsTo(UserSubscription, {
  foreignKey: 'subscription_id',
  as: 'subscription'
});

TierChangeCalculation.belongsTo(SubscriptionPlan, {
  foreignKey: 'old_plan_id',
  as: 'old_plan'
});

TierChangeCalculation.belongsTo(SubscriptionPlan, {
  foreignKey: 'new_plan_id',
  as: 'new_plan'
});

module.exports = {
  User,
  MembershipTier,
  MembershipTierBenefit,
  SubscriptionPlan,
  UserSubscription,
  SubscriptionChange,
  Invoice,
  InvoiceItem,
  Payment,
  CouponTemplate,
  UserCoupon,
  CouponRedemption,
  Promotion,
  PromotionRule,
  PromotionParticipation,
  DynamicPricingRule,
  UpgradeRecommendation,
  TierChangeCalculation
};
