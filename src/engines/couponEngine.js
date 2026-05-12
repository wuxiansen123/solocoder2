const moment = require('moment');
const crypto = require('crypto');

const LOCK_TTL = 15 * 60;

const LUA_INVENTORY_SCRIPT = `
local templateId = KEYS[1]
local userId = KEYS[2]
local deviceId = KEYS[3]
local perUserLimit = tonumber(ARGV[1])
local perDeviceLimit = tonumber(ARGV[2])
local now = ARGV[3]

local inventoryKey = "coupon:inventory:" .. templateId
local userLimitKey = "coupon:user_limit:" .. templateId .. ":" .. userId
local deviceLimitKey = "coupon:device_limit:" .. templateId .. ":" .. deviceId

local inventory = redis.call("GET", inventoryKey)
if inventory == false or tonumber(inventory) <= 0 then
  return cjson.encode({ success = false, code = "INSUFFICIENT_INVENTORY", message = "库存不足" })
end

if perUserLimit > 0 then
  local userCount = redis.call("GET", userLimitKey)
  if userCount and tonumber(userCount) >= perUserLimit then
    return cjson.encode({ success = false, code = "USER_LIMIT_EXCEEDED", message = "用户已达领取上限" })
  end
end

if perDeviceLimit > 0 then
  local deviceCount = redis.call("GET", deviceLimitKey)
  if deviceCount and tonumber(deviceCount) >= perDeviceLimit then
    return cjson.encode({ success = false, code = "DEVICE_LIMIT_EXCEEDED", message = "设备已达领取上限" })
  end
end

local newInventory = redis.call("DECR", inventoryKey)
if newInventory < 0 then
  redis.call("INCR", inventoryKey)
  return cjson.encode({ success = false, code = "INSUFFICIENT_INVENTORY", message = "库存不足" })
end

if perUserLimit > 0 then
  redis.call("INCR", userLimitKey)
  redis.call("EXPIRE", userLimitKey, 86400 * 365)
end

if perDeviceLimit > 0 then
  redis.call("INCR", deviceLimitKey)
  redis.call("EXPIRE", deviceLimitKey, 86400 * 30)
end

return cjson.encode({ 
  success = true, 
  code = "SUCCESS", 
  inventory = newInventory,
  userCount = perUserLimit > 0 and tonumber(redis.call("GET", userLimitKey)) or 0,
  deviceCount = perDeviceLimit > 0 and tonumber(redis.call("GET", deviceLimitKey)) or 0
})
`;

const LUA_RELEASE_INVENTORY_SCRIPT = `
local templateId = KEYS[1]
local userId = KEYS[2]
local deviceId = KEYS[3]

local inventoryKey = "coupon:inventory:" .. templateId
local userLimitKey = "coupon:user_limit:" .. templateId .. ":" .. userId
local deviceLimitKey = "coupon:device_limit:" .. templateId .. ":" .. deviceId

redis.call("INCR", inventoryKey)

if redis.call("GET", userLimitKey) then
  local newUserCount = redis.call("DECR", userLimitKey)
  if newUserCount <= 0 then
    redis.call("DEL", userLimitKey)
  end
end

if redis.call("GET", deviceLimitKey) then
  local newDeviceCount = redis.call("DECR", deviceLimitKey)
  if newDeviceCount <= 0 then
    redis.call("DEL", deviceLimitKey)
  end
end

return cjson.encode({ success = true })
`;

const LUA_LOCK_COUPON_SCRIPT = `
local couponId = KEYS[1]
local userId = KEYS[2]
local orderId = ARGV[1]
local ttl = tonumber(ARGV[2])

local lockKey = "coupon:lock:" .. couponId
local currentLock = redis.call("GET", lockKey)

if currentLock then
  local lockData = cjson.decode(currentLock)
  if lockData.userId ~= userId then
    return cjson.encode({ 
      success = false, 
      code = "ALREADY_LOCKED", 
      message = "优惠券已被锁定",
      lockedBy: lockData.userId,
      lockedAt: lockData.lockedAt
    })
  end
end

local lockData = {
  couponId = couponId,
  userId = userId,
  orderId = orderId,
  lockedAt = redis.call("TIME")[1],
  expiresAt = redis.call("TIME")[1] + ttl
}

redis.call("SET", lockKey, cjson.encode(lockData), "EX", ttl)

return cjson.encode({ success = true, lock = lockData })
`;

const LUA_RELEASE_LOCK_SCRIPT = `
local couponId = KEYS[1]
local userId = KEYS[2]

local lockKey = "coupon:lock:" .. couponId
local currentLock = redis.call("GET", lockKey)

if not currentLock then
  return cjson.encode({ success = true, message = "无锁可释放" })
end

local lockData = cjson.decode(currentLock)
if lockData.userId ~= userId then
  return cjson.encode({ 
    success = false, 
    code = "NOT_LOCK_OWNER", 
    message = "无权释放他人锁定的优惠券"
  })
end

redis.call("DEL", lockKey)
return cjson.encode({ success = true, releasedLock = lockData })
`;

const COUPON_STATUS = {
  ACTIVE: 'active',
  USED: 'used',
  EXPIRED: 'expired',
  LOCKED: 'locked',
  REVOKED: 'revoked'
};

const EVENT_TYPES = {
  CREATED: 'created',
  ISSUED: 'issued',
  LOCKED: 'locked',
  UNLOCKED: 'unlocked',
  REDEEMED: 'redeemed',
  EXPIRED: 'expired',
  REVOKED: 'revoked'
};

class CouponEngine {
  constructor(options = {}) {
    this.redis = options.redis;
    this.lockTtl = options.lockTtl || LOCK_TTL;
  }

  async atomicDecrementInventory(templateId, userId, deviceFingerprint, limits = {}) {
    if (!this.redis) {
      return { success: true, inventory: -1 };
    }

    const result = await this.redis.eval(
      LUA_INVENTORY_SCRIPT,
      3,
      templateId,
      userId || 'anonymous',
      deviceFingerprint || 'unknown',
      limits.perUserLimit || 0,
      limits.perDeviceLimit || 0,
      moment().toISOString()
    );

    return typeof result === 'string' ? JSON.parse(result) : result;
  }

  async atomicReleaseInventory(templateId, userId, deviceFingerprint) {
    if (!this.redis) {
      return { success: true };
    }

    const result = await this.redis.eval(
      LUA_RELEASE_INVENTORY_SCRIPT,
      3,
      templateId,
      userId || 'anonymous',
      deviceFingerprint || 'unknown'
    );

    return typeof result === 'string' ? JSON.parse(result) : result;
  }

  async lockCoupon(couponId, userId, options = {}) {
    if (!this.redis) {
      return { success: true, lock: { couponId, userId } };
    }

    const result = await this.redis.eval(
      LUA_LOCK_COUPON_SCRIPT,
      2,
      couponId,
      userId,
      options.orderId || '',
      this.lockTtl
    );

    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return parsed;
  }

  async releaseLock(couponId, userId) {
    if (!this.redis) {
      return { success: true };
    }

    const result = await this.redis.eval(
      LUA_RELEASE_LOCK_SCRIPT,
      2,
      couponId,
      userId
    );

    const parsed = typeof result === 'string' ? JSON.parse(result) : result;
    return parsed;
  }

  async checkLock(couponId) {
    if (!this.redis) {
      return null;
    }

    const lockKey = `coupon:lock:${couponId}`;
    const lockData = await this.redis.get(lockKey);
    
    if (!lockData) return null;
    
    const parsed = typeof lockData === 'string' ? JSON.parse(lockData) : lockData;
    return parsed;
  }

  createEvent(coupon, eventType, data = {}) {
    return {
      id: crypto.randomUUID(),
      couponId: coupon.id || coupon.coupon_id,
      couponCode: coupon.coupon_code || coupon.code,
      eventType,
      data,
      timestamp: moment().toISOString(),
      userId: coupon.user_id || data.userId
    };
  }

  validateCouponForUse(userCoupon, template, options = {}) {
    const now = moment();
    const errors = [];

    if (!userCoupon) {
      return { valid: false, errors: ['COUPON_NOT_FOUND'] };
    }

    if (userCoupon.status === COUPON_STATUS.USED) {
      errors.push('COUPON_ALREADY_USED');
    }

    if (userCoupon.status === COUPON_STATUS.EXPIRED) {
      errors.push('COUPON_EXPIRED');
    }

    if (userCoupon.status === COUPON_STATUS.REVOKED) {
      errors.push('COUPON_REVOKED');
    }

    if (userCoupon.valid_from && moment(userCoupon.valid_from).isAfter(now)) {
      errors.push('COUPON_NOT_YET_VALID');
    }

    if (userCoupon.valid_until && moment(userCoupon.valid_until).isBefore(now)) {
      errors.push('COUPON_EXPIRED');
    }

    if (template) {
      const minOrderValue = template.min_order_value || 0;
      const orderAmount = options.orderAmount || 0;

      if (orderAmount < minOrderValue) {
        errors.push('MIN_ORDER_VALUE_NOT_MET');
      }

      if (template.coupon_type === 'percentage' && template.maximum_discount) {
      }
    }

    return {
      valid: errors.length === 0,
      errors
    };
  }

  calculateDiscount(template, orderAmount) {
    let discountAmount = 0;

    switch (template.coupon_type) {
      case 'fixed':
        discountAmount = template.discount_value || 0;
        break;

      case 'percentage':
        discountAmount = orderAmount * (template.discount_percentage / 100);
        if (template.maximum_discount) {
          discountAmount = Math.min(discountAmount, template.maximum_discount);
        }
        break;

      case 'free_trial':
        discountAmount = orderAmount;
        break;

      default:
        discountAmount = 0;
    }

    discountAmount = Math.min(discountAmount, orderAmount);
    discountAmount = Math.round(discountAmount * 100) / 100;

    const finalAmount = Math.max(0, orderAmount - discountAmount);

    return {
      discountAmount,
      finalAmount,
      originalAmount: orderAmount,
      discountType: template.coupon_type,
      discountPercentage: template.discount_percentage,
      discountValue: template.discount_value
    };
  }

  generateCouponCode(prefix = 'COUPON', options = {}) {
    const length = options.length || 8;
    const charset = options.charset || 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const useSegments = options.segments !== false;
    
    let code = prefix ? `${prefix}-` : '';
    
    for (let i = 0; i < length; i++) {
      code += charset.charAt(Math.floor(Math.random() * charset.length));
      if (useSegments && (i + 1) % 4 === 0 && i !== length - 1) {
        code += '-';
      }
    }
    
    return code;
  }

  static getInventoryKey(templateId) {
    return `coupon:inventory:${templateId}`;
  }

  static getUserLimitKey(templateId, userId) {
    return `coupon:user_limit:${templateId}:${userId}`;
  }

  static getDeviceLimitKey(templateId, deviceId) {
    return `coupon:device_limit:${templateId}:${deviceId}`;
  }

  static getLockKey(couponId) {
    return `coupon:lock:${couponId}`;
  }
}

CouponEngine.STATUS = COUPON_STATUS;
CouponEngine.EVENT_TYPES = EVENT_TYPES;

module.exports = CouponEngine;
module.exports.default = CouponEngine;
module.exports.LUA_INVENTORY_SCRIPT = LUA_INVENTORY_SCRIPT;
module.exports.LUA_LOCK_COUPON_SCRIPT = LUA_LOCK_COUPON_SCRIPT;
module.exports.LUA_RELEASE_LOCK_SCRIPT = LUA_RELEASE_LOCK_SCRIPT;
