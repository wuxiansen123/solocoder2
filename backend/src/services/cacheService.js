const redisClient = require('../config/redis');
const { Form, FormField } = require('../models');
const logger = require('../utils/logger');

const CACHE_TTL = 5 * 60;

const getFormCacheKey = (formId) => `form:${formId}:published`;

const getRefreshTokenCacheKey = (userId) => `refresh:${userId}`;

const cachePublishedForm = async (formId) => {
  try {
    const form = await Form.findByPk(formId);
    if (!form || form.status !== 'published' || !form.publishedVersion) {
      return null;
    }

    const fields = await FormField.findAll({
      where: {
        formId,
        versionNumber: form.publishedVersion,
      },
      order: [['position', 'ASC']],
    });

    const formData = {
      id: form.id,
      title: form.title,
      description: form.description,
      status: form.status,
      version: form.publishedVersion,
      themeConfig: form.themeConfig,
      thankYouMessage: form.thankYouMessage,
      redirectUrl: form.redirectUrl,
      isAnonymousAllowed: form.isAnonymousAllowed,
      submissionsLimit: form.submissionsLimit,
      fields: fields.map((f) => ({
        id: f.fieldId,
        type: f.fieldType,
        position: f.position,
        config: f.config,
      })),
    };

    await redisClient.setEx(
      getFormCacheKey(formId),
      CACHE_TTL,
      JSON.stringify(formData)
    );

    return formData;
  } catch (error) {
    logger.error('Error caching published form:', error);
    return null;
  }
};

const getPublishedForm = async (formId) => {
  try {
    const cacheKey = getFormCacheKey(formId);
    const cached = await redisClient.get(cacheKey);

    if (cached) {
      return JSON.parse(cached);
    }

    return await cachePublishedForm(formId);
  } catch (error) {
    logger.error('Error getting published form from cache:', error);
    return null;
  }
};

const invalidateFormCache = async (formId) => {
  try {
    await redisClient.del(getFormCacheKey(formId));
  } catch (error) {
    logger.error('Error invalidating form cache:', error);
  }
};

const cacheRefreshToken = async (userId, token, expiresIn) => {
  try {
    const cacheKey = getRefreshTokenCacheKey(userId);
    await redisClient.setEx(cacheKey, expiresIn, token);
  } catch (error) {
    logger.error('Error caching refresh token:', error);
  }
};

const getCachedRefreshToken = async (userId) => {
  try {
    const cacheKey = getRefreshTokenCacheKey(userId);
    return await redisClient.get(cacheKey);
  } catch (error) {
    logger.error('Error getting cached refresh token:', error);
    return null;
  }
};

const invalidateRefreshToken = async (userId) => {
  try {
    const cacheKey = getRefreshTokenCacheKey(userId);
    await redisClient.del(cacheKey);
  } catch (error) {
    logger.error('Error invalidating refresh token:', error);
  }
};

module.exports = {
  cachePublishedForm,
  getPublishedForm,
  invalidateFormCache,
  cacheRefreshToken,
  getCachedRefreshToken,
  invalidateRefreshToken,
};
