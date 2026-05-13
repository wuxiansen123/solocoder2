const express = require('express');
const router = express.Router();
const searchController = require('../controllers/searchController');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/boards/:boardId/cards', searchController.searchCards);
router.get('/boards/:boardId/suggestions', searchController.getSuggestions);
router.get('/boards/:boardId/history', searchController.getSearchHistory);
router.delete('/history', searchController.clearSearchHistory);

module.exports = router;
