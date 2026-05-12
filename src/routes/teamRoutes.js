const express = require('express');
const router = express.Router();
const teamController = require('../controllers/teamController');
const { authMiddleware, requireAdmin } = require('../middleware/auth');

router.use(authMiddleware);

router.post('/', teamController.createTeam);
router.get('/', teamController.getTeams);

router.get('/:id', teamController.getTeamById);
router.put('/:id', teamController.updateTeam);
router.delete('/:id', teamController.deleteTeam);

router.post('/:id/members', teamController.addTeamMember);
router.get('/:id/members', teamController.getTeamMembers);
router.delete('/:id/members/:userId', teamController.removeTeamMember);
router.put('/:id/members/:userId/role', teamController.updateMemberRole);

module.exports = router;
