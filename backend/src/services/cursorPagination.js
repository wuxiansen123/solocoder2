const { Op } = require('sequelize');
const logger = require('../utils/logger');

const encodeCursor = (createdAt, id) => {
  const data = { createdAt: new Date(createdAt).toISOString(), id };
  return Buffer.from(JSON.stringify(data)).toString('base64');
};

const decodeCursor = (cursor) => {
  if (!cursor) {
    return null;
  }

  try {
    const decoded = Buffer.from(cursor, 'base64').toString('utf-8');
    return JSON.parse(decoded);
  } catch (error) {
    logger.warn('Invalid cursor format:', error);
    return null;
  }
};

const buildCursorQuery = (
  cursor, isDescending = true) => {
  const decoded = decodeCursor(cursor);
  if (!decoded) {
    return { where: null, replacements: null };
  }

  const { createdAt, id } = decoded;

  if (isDescending) {
    return {
      where: {
        [Op.or]: [
          { created_at: { [Op.lt]: new Date(createdAt) } },
          {
            [Op.and]: [
              { created_at: new Date(createdAt) } },
              { id: { [Op.lt]: id } }
            ]
          }
        ]
      },
      replacements: null
    };
  } else {
    return {
      where: {
        [Op.or]: [
          { created_at: { [Op.gt]: new Date(createdAt) } },
          {
            [Op.and]: [
              { created_at: new Date(createdAt) } },
              { id: { [Op.gt]: id } }
            ]
          }
        ]
      },
      replacements: null
    };
  }
};

const getPaginationInfo = (
  items, pageSize, isDescending = true) => {
  if (items.length === 0) {
    return {
      items: [],
      lastEvaluatedKey: null,
      hasMore: false,
      count: 0,
    };
  }

  const hasMore = items.length > pageSize;
  const slicedItems = hasMore ? items.slice(0, pageSize) : items;

  let lastEvaluatedKey = null;

  if (slicedItems.length > 0) {
    const lastItem = slicedItems[slicedItems.length - 1];
    lastEvaluatedKey = encodeCursor(lastItem.created_at || lastItem.createdAt, lastItem.id);
  }

  return {
    items: slicedItems,
    lastEvaluatedKey,
    hasMore,
    count: slicedItems.length,
  };
};

const buildOrderQuery = (sortField = 'created_at', sortOrder = 'DESC') => {
  const order = [];

  if (sortField === 'created_at' || sortField === 'createdAt') {
    order.push(['created_at', sortOrder);
    order.push(['id', sortOrder]);
  } else {
    order.push([sortField, sortOrder]);
    order.push(['created_at', sortOrder]);
  }

  return order;
};

const buildFilterConditions = (filters = {}) => {
  const where = {};

  if (filters.formId) {
    where.form_id = filters.formId;
  }

  if (filters.status) {
    where.status = filters.status;
  }

  if (filters.approvalStatus) {
    where.approval_status = filters.approvalStatus;
  }

  if (filters.createdBy) {
    where.created_by = filters.createdBy;
  }

  if (filters.startDate) {
    where.created_at = {
      ...where.created_at,
      [Op.gte]: new Date(filters.startDate),
    };
  }

  if (filters.endDate) {
    where.created_at = {
      ...where.created_at,
      [Op.lte]: new Date(filters.endDate),
    };
  }

  return where;
};

const buildSearchConditions = (search, searchField, model) => {
  if (!search) {
    return null;
  }

  const conditions = [];

  if (searchField) {
    const jsonPath = `field_values->>'${searchField}'`;
    conditions.push({
      [Op.and]: [
        sequelize.literal(`${jsonPath} LIKE ?`,
        [`%${search}%`],
      ],
    });
  } else {
    conditions.push({
      [Op.or]: [
        sequelize.literal(`field_values::text LIKE ?`),
        [`%${search}%`],
      ],
    });
  }

  return { [Op.and]: conditions };
};

module.exports = {
  encodeCursor,
  decodeCursor,
  buildCursorQuery,
  getPaginationInfo,
  buildOrderQuery,
  buildFilterConditions,
  buildSearchConditions,
};
