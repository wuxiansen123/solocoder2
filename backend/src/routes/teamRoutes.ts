import { Router } from 'express';
import {
  createTeam,
  getMyTeams,
  getTeam,
  updateTeam,
  deleteTeam,
  getTeamMembers,
  updateMemberRole,
  removeMember,
  createInvitation,
  joinTeamWithInvitation,
} from '../controllers/teamController';
import { authenticate, requireTeamRole } from '../middleware/auth';

const router = Router();

router.use(authenticate);

router.get('/my', getMyTeams);
router.post('/', createTeam);

router.get('/invite/:token', joinTeamWithInvitation);

router.get('/:teamId', getTeam);
router.put('/:teamId', requireTeamRole(['admin']), updateTeam);
router.delete('/:teamId', requireTeamRole(['admin']), deleteTeam);

router.get('/:teamId/members', getTeamMembers);
router.put('/:teamId/members/:userId/role', requireTeamRole(['admin']), updateMemberRole);
router.delete('/:teamId/members/:userId', requireTeamRole(['admin']), removeMember);

router.post('/:teamId/invitations', requireTeamRole(['admin']), createInvitation);

export default router;
