const express = require('express');
const router = express.Router();
const automationController = require('../controllers/automationController');
const { authenticateToken } = require('../middleware/auth');

router.use(authenticateToken);

router.post('/', automationController.createRule);
router.put('/:ruleId', automationController.updateRule);
router.delete('/:ruleId', automationController.deleteRule);

router.get('/board/:boardId', automationController.getBoardRules);
router.get('/team/:teamId', automationController.getTeamRules);
router.get('/:ruleId/logs', automationController.getRuleExecutionLogs);

module.exports = router;
