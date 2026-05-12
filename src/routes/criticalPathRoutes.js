const express = require('express');
const router = express.Router();
const CriticalPathController = require('../controllers/criticalPathController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/project/:projectId', CriticalPathController.calculateCriticalPath);
router.get('/project/:projectId/detect-cycle', CriticalPathController.detectCyclicDependencies);

router.get('/task/:taskId', CriticalPathController.getTaskCriticalPathInfo);
router.get('/task/:taskId/dependents', CriticalPathController.getDependentTasks);
router.post('/task/:taskId/delay', CriticalPathController.handleTaskDelay);

router.post('/task/:taskId/dependency', CriticalPathController.addTaskDependency);
router.delete('/task/:taskId/dependency/:dependsOnTaskId', CriticalPathController.removeTaskDependency);

module.exports = router;
