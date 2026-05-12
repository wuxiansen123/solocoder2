const express = require('express');
const router = express.Router();
const WorkflowController = require('../controllers/workflowController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/', WorkflowController.listWorkflows);
router.get('/type/:projectType', WorkflowController.getWorkflowByProjectType);
router.post('/', WorkflowController.createWorkflow);
router.get('/:workflowId', WorkflowController.getWorkflowDetail);
router.put('/:workflowId', WorkflowController.updateWorkflow);
router.delete('/:workflowId', WorkflowController.deleteWorkflow);

router.get('/task/:taskId/transitions', WorkflowController.getAvailableTransitions);
router.post('/task/:taskId/transition', WorkflowController.executeTransition);

module.exports = router;
