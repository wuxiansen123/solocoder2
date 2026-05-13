const filterService = require('../services/filterService');
const { successResponse, errorResponse } = require('../middleware');

const saveFilter = async (req, res, next) => {
  try {
    const { boardId } = req.params;
    const { name, criteria, isDefault } = req.body;

    if (!name) {
      return errorResponse(res, 'Filter name is required', 400);
    }

    const filter = await filterService.saveFilter(req.user.id, boardId, {
      name,
      criteria: criteria || {},
      isDefault,
    });

    return successResponse(res, filter);
  } catch (err) {
    next(err);
  }
};

const getUserFilters = async (req, res, next) => {
  try {
    const { boardId } = req.params;

    const filters = await filterService.getUserFilters(req.user.id, boardId);

    return successResponse(res, filters);
  } catch (err) {
    next(err);
  }
};

const updateFilter = async (req, res, next) => {
  try {
    const { filterId } = req.params;
    const { name, criteria, isDefault } = req.body;

    const filter = await filterService.updateFilter(req.user.id, filterId, {
      name,
      criteria,
      isDefault,
    });

    return successResponse(res, filter);
  } catch (err) {
    next(err);
  }
};

const deleteFilter = async (req, res, next) => {
  try {
    const { filterId } = req.params;

    await filterService.deleteFilter(req.user.id, filterId);

    return successResponse(res, { message: 'Filter deleted successfully' });
  } catch (err) {
    next(err);
  }
};

module.exports = {
  saveFilter,
  getUserFilters,
  updateFilter,
  deleteFilter,
};
