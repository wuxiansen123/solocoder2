const cache = require('./tieredCache');
const { Form, FormVersion, FormField } = require('../models');
const logger = require('../utils/logger');

const CACHE_KEYS = {
  PUBLISHED_FORM: (formId) => `form:${formId}:published`,
  FORM_FIELDS: (formId) => `form:${formId}:fields`,
  FORM_STATS: (formId) => `form:${formId}:stats`,
  SUBMISSION_COUNT: (formId) => `form:${formId}:submissions:count`,
  FILE_METADATA: (fileId) => `file:${fileId}:metadata`,
};

const CACHE_TTL = {
  PUBLISHED_FORM: 5 * 60 * 1000,
  FORM_FIELDS: 10 * 60 * 1000,
  FORM_STATS: 60 * 1000,
  SUBMISSION_COUNT: 5 * 60 * 1000,
  FILE_METADATA: 30 * 60 * 1000,
};

const getPublishedForm = async (formId) => {
  const cacheKey = CACHE_KEYS.PUBLISHED_FORM(formId);

  const cached = await cache.get(cacheKey);
  if (cached) {
    logger.debug(`Cache HIT: getPublishedForm for ${formId}`);
    return cached;
  }

  logger.debug(`Cache MISS: getPublishedForm for ${formId}`);

  const form = await Form.findOne({
    where: { id: formId, status: 'published' },
    include: [{ model: FormVersion, as: 'publishedVersion' }],
  });

  if (!form) {
    return null;
  }

  const formData = form.toJSON();

  await cache.set(cacheKey, formData, {
    ttl: CACHE_TTL.PUBLISHED_FORM,
  });

  return formData;
};

const getFormFields = async (formId, versionId = null) => {
  const cacheKey = versionId
    ? `${CACHE_KEYS.FORM_FIELDS(formId)}:${versionId}`
    : CACHE_KEYS.FORM_FIELDS(formId);

  const cached = await cache.get(cacheKey);
  if (cached) {
    logger.debug(`Cache HIT: getFormFields for ${formId}`);
    return cached;
  }

  logger.debug(`Cache MISS: getFormFields for ${formId}`);

  const whereClause = versionId
    ? { form_id: formId, version_id: versionId }
    : { form_id: formId };

  const fields = await FormField.findAll({
    where: whereClause,
    order: [['order', 'ASC']],
  });

  const fieldsData = fields.map((f) => f.toJSON());

  await cache.set(cacheKey, fieldsData, {
    ttl: CACHE_TTL.FORM_FIELDS,
  });

  return fieldsData;
};

const getFormStats = async (formId, calculateFn = null) => {
  const cacheKey = CACHE_KEYS.FORM_STATS(formId);

  const cached = await cache.get(cacheKey);
  if (cached) {
    logger.debug(`Cache HIT: getFormStats for ${formId}`);
    return cached;
  }

  logger.debug(`Cache MISS: getFormStats for ${formId}`);

  if (!calculateFn) {
    return null;
  }

  const stats = await calculateFn(formId);

  if (stats) {
    await cache.set(cacheKey, stats, {
      ttl: CACHE_TTL.FORM_STATS,
    });
  }

  return stats;
};

const invalidateFormCache = async (formId) => {
  logger.info(`Invalidating cache for form: ${formId}`);

  await cache.del(CACHE_KEYS.PUBLISHED_FORM(formId));
  await cache.del(CACHE_KEYS.FORM_STATS(formId));
  await cache.del(CACHE_KEYS.SUBMISSION_COUNT(formId));

  await cache.delByPattern(`${CACHE_KEYS.FORM_FIELDS(formId)}*`);
};

const invalidateFormFieldsCache = async (formId) => {
  logger.info(`Invalidating fields cache for form: ${formId}`);

  await cache.del(CACHE_KEYS.PUBLISHED_FORM(formId));
  await cache.delByPattern(`${CACHE_KEYS.FORM_FIELDS(formId)}*`);
};

const invalidateFormStatsCache = async (formId) => {
  logger.info(`Invalidating stats cache for form: ${formId}`);

  await cache.del(CACHE_KEYS.FORM_STATS(formId));
  await cache.del(CACHE_KEYS.SUBMISSION_COUNT(formId));
};

const getFileMetadata = async (fileId) => {
  const cacheKey = CACHE_KEYS.FILE_METADATA(fileId);

  const cached = await cache.get(cacheKey);
  if (cached) {
    logger.debug(`Cache HIT: getFileMetadata for ${fileId}`);
    return cached;
  }

  return null;
};

const setFileMetadata = async (fileId, metadata) => {
  const cacheKey = CACHE_KEYS.FILE_METADATA(fileId);

  await cache.set(cacheKey, metadata, {
    ttl: CACHE_TTL.FILE_METADATA,
  });
};

const invalidateFileCache = async (fileId) => {
  logger.info(`Invalidating cache for file: ${fileId}`);

  await cache.del(CACHE_KEYS.FILE_METADATA(fileId));
};

const getCacheStats = () => {
  return cache.getStats();
};

module.exports = {
  CACHE_KEYS,
  CACHE_TTL,
  getPublishedForm,
  getFormFields,
  getFormStats,
  invalidateFormCache,
  invalidateFormFieldsCache,
  invalidateFormStatsCache,
  getFileMetadata,
  setFileMetadata,
  invalidateFileCache,
  getCacheStats,
};
