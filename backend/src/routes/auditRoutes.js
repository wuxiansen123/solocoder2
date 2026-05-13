const express = require('express');
const router = express.Router();
const auditController = require('../controllers/auditController');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

router.get('/board/:boardId', auditController.getBoardLogs);
router.get('/card/:cardId', auditController.getCardLogs);

module.exports = router;
