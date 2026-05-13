const express = require('express');
const router = express.Router();
const filterController = require('../controllers/filterController');
const { protect } = require('../middleware');

router.use(protect);

router.post('/boards/:boardId/filters', filterController.saveFilter);
router.get('/boards/:boardId/filters', filterController.getUserFilters);

router.put('/filters/:filterId', filterController.updateFilter);
router.delete('/filters/:filterId', filterController.deleteFilter);

module.exports = router;
