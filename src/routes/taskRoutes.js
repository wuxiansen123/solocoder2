const express = require('express');
const router = express.Router();
const taskController = require('../controllers/taskController');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.post('/', taskController.createTask);
router.get('/', taskController.getTasks);

router.get('/:id', taskController.getTaskById);
router.put('/:id', taskController.updateTask);
router.delete('/:id', taskController.deleteTask);

router.post('/:id/dependencies', taskController.addTaskDependency);
router.get('/:id/dependencies', taskController.getTaskDependencies);
router.delete('/:id/dependencies/:dependencyId', taskController.removeTaskDependency);

router.post('/:id/comments', taskController.addComment);
router.get('/:id/comments', taskController.getTaskComments);
router.delete('/:id/comments/:commentId', taskController.deleteComment);

router.get('/projects/:projectId/milestones', taskController.getMilestones);
router.post('/projects/:projectId/milestones', taskController.createMilestone);
router.put('/projects/:projectId/milestones/:milestoneId', taskController.updateMilestone);
router.delete('/projects/:projectId/milestones/:milestoneId', taskController.deleteMilestone);

module.exports = router;
