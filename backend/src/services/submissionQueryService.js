const { Submission, UploadedFile } = require('../models');
const { Op, sequelize } = require('sequelize');
const cursorPagination = require('./cursorPagination');
const formCache = require('./formCacheService');
const logger = require('../utils/logger');

const getFormSubmissionsCursor = async (
  formId,
  userId,
  options = {}
) => {
  const {
    cursor,
    limit = 20,
    sortField = 'created_at',
    sortOrder = 'DESC',
    status,
    approvalStatus,
    search,
    searchField,
    startDate,
    endDate,
  } = options;

  const startTime = performance.now();

  try {
    const where = { form_id: formId };

    if (status) {
      where.status = status;
    }

    if (approvalStatus) {
      where.approval_status = approvalStatus;
    }

    if (startDate) {
      where.created_at = {
        [Op.gte]: new Date(startDate),
      };
    }

    if (endDate) {
      where.created_at = {
        ...where.created_at,
        [Op.lte]: new Date(endDate),
      };
    }

    const cursorCondition = cursorPagination.buildCursorQuery(
      cursor,
      sortOrder === 'DESC'
    );

    if (cursorCondition.where) {
      Object.assign(where, cursorCondition.where);
    }

    if (search) {
      if (searchField) {
        where[Op.and] = [
          sequelize.literal(`field_values->>'${searchField}' LIKE ?`,
            [`%${search}%`],
          ],
        ];
      } else {
        where[Op.and] = [
          sequelize.literal(`field_values::text LIKE ?`),
          [`%${search}%`],
        ];
      }
    }

    const order = cursorPagination.buildOrderQuery(sortField, sortOrder);

    const submissions = await Submission.findAll({
      where,
      order,
      limit: limit + 1,
      include: [{ model: UploadedFile, as: 'files' }],
    });

    const paginationInfo = cursorPagination.getPaginationInfo(
      submissions,
      limit,
      sortOrder === 'DESC'
    );

    const duration = performance.now() - startTime;
    logger.debug(
      `getFormSubmissionsCursor: form=${formId}, count=${paginationInfo.count}, duration=${duration.toFixed(2)}ms`
    );

    return {
      items: paginationInfo.items,
      lastEvaluatedKey: paginationInfo.lastEvaluatedKey,
      hasMore: paginationInfo.hasMore,
      count: paginationInfo.count,
      queryTime: duration,
    };
  } catch (error) {
    logger.error('getFormSubmissionsCursor error:', error);
    throw error;
  }
};

const getSubmissionStats = async (formId) => {
  return await formCache.getFormStats(formId, async (fId) => {
    const startTime = performance.now();

    const totalPromise = Submission.count({ where: { form_id: fId } });

    const todayStart = new Date();
    todayStart.setHours(0, 0, 0, 0);
    const todayPromise = Submission.count({
      where: {
        form_id: fId,
        created_at: { [Op.gte]: todayStart },
      },
    });

    const pendingPromise = Submission.count({
      where: {
        form_id: fId,
        approval_status: 'pending_approval',
      },
    });

    const [total, today, pending] = await Promise.all([
      totalPromise,
      todayPromise,
      pendingPromise,
    ]);

    const duration = performance.now() - startTime;
    logger.debug(
      `getSubmissionStats: form=${fId}, total=${total}, today=${today}, pending=${pending}, duration=${duration.toFixed(2)}ms`
    );

    return {
      total,
      today,
      pending_approval: pending,
      statsTime: duration,
    };
  });
};

const getExportData = async (
  formId,
  options = {}
) => {
  const {
    status,
    approvalStatus,
    startDate,
    endDate,
    limit = 1000,
    offset = 0,
  } = options;

  const startTime = performance.now();

  try {
    const where = { form_id: formId };

    if (status) {
      where.status = status;
    }

    if (approvalStatus) {
      where.approval_status = approvalStatus;
    }

    if (startDate) {
      where.created_at = {
        [Op.gte]: new Date(startDate),
      };
    }

    if (endDate) {
      where.created_at = {
        ...where.created_at,
        [Op.lte]: new Date(endDate),
      };
    }

    const submissions = await Submission.findAll({
      where,
      order: [['created_at', 'DESC']],
      limit,
      offset,
      include: [{ model: UploadedFile, as: 'files' }],
    });

    const duration = performance.now() - startTime;
    logger.debug(
      `getExportData: form=${formId}, count=${submissions.length}, duration=${duration.toFixed(2)}ms`
    );

    return submissions;
  } catch (error) {
    logger.error('getExportData error:', error);
    throw error;
  }
};

const getSubmission = async (submissionId, userId) => {
  const startTime = performance.now();

  try {
    const submission = await Submission.findOne({
      where: { id: submissionId },
      include: [{ model: UploadedFile, as: 'files' }],
    });

    const duration = performance.now() - startTime;
    logger.debug(
      `getSubmission: id=${submissionId}, duration=${duration.toFixed(2)}ms`
    );

    return submission;
  } catch (error) {
    logger.error('getSubmission error:', error);
    throw error;
  }
};

module.exports = {
  getFormSubmissionsCursor,
  getSubmissionStats,
  getExportData,
  getSubmission,
};
