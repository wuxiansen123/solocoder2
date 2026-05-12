const express = require('express');
const router = express.Router();
const projectController = require('../controllers/projectController');
const { authMiddleware } = require('../middleware/auth');

router.use(authMiddleware);

router.post('/', projectController.createProject);
router.get('/', projectController.getProjects);
router.get('/active', projectController.getActiveProjects);

router.get('/:id', projectController.getProjectById);
router.put('/:id', projectController.updateProject);
router.delete('/:id', projectController.deleteProject);

router.get('/:id/stats', projectController.getProjectStats);
router.get('/:id/progress', projectController.getProjectProgress);
router.get('/:id/gantt', projectController.getGanttData);
router.get('/:id/stats/completion', projectController.getTaskCompletionStats);
router.get('/:id/timeline', projectController.getProjectTimeline);
router.get('/:id/activities', projectController.getProjectActivities);

router.post('/:id/members', projectController.addProjectMember);
router.delete('/:id/members/:userId', projectController.removeProjectMember);
router.put('/:id/members/:userId/role', projectController.updateMemberRole);

module.exports = router;
