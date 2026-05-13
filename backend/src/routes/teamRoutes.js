const express = require('express');
const router = express.Router();
const teamController = require('../controllers/teamController');
const { protect } = require('../middleware');

router.use(protect);

router.post('/', teamController.createTeam);
router.get('/', teamController.getUserTeams);
router.get('/invitations/:token', teamController.getInvitation);
router.post('/invitations/:token/accept', teamController.acceptInvitation);

router.get('/:teamId', teamController.getTeamById);
router.put('/:teamId', teamController.updateTeam);
router.delete('/:teamId', teamController.deleteTeam);

router.get('/:teamId/members', teamController.getTeamMembers);
router.put('/:teamId/members/:memberId/role', teamController.updateTeamMemberRole);
router.delete('/:teamId/members/:memberId', teamController.removeTeamMember);

router.post('/:teamId/invitations', teamController.createInvitation);

module.exports = router;
