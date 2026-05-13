const express = require('express');
const teamController = require('../controllers/teamController');
const { protect } = require('../middleware');

const router = express.Router();

router.use(protect);

router.get('/my', teamController.getUserTeams);
router.post('/', teamController.createTeam);
router.post('/invitations/:token/accept', teamController.acceptInvitation);

router.get('/:teamId', teamController.getTeamById);
router.put('/:teamId', teamController.updateTeam);
router.delete('/:teamId', teamController.deleteTeam);

router.get('/:teamId/members', teamController.getTeamMembers);
router.put('/:teamId/members/:memberId/role', teamController.updateMemberRole);
router.delete('/:teamId/members/:memberId', teamController.removeTeamMember);

router.post('/:teamId/invitations', teamController.createInvitation);
router.get('/:teamId/invitations', teamController.getTeamInvitations);

module.exports = router;
