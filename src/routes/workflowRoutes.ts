import { Router } from 'express';
import {
  createWorkflowHandler,
  addNodeHandler,
  addEdgeHandler,
  getWorkflowHandler,
  listWorkflowsHandler,
  triggerWorkflowHandler,
  publishWorkflowHandler,
  listWorkflowInstancesHandler,
  getWorkflowInstanceHandler,
} from '../controllers/workflowController';
import { extractTenant, authenticate } from '../middleware/auth';

const router = Router();

router.use(authenticate);
router.use(extractTenant);

router.post('/', createWorkflowHandler);
router.get('/', listWorkflowsHandler);
router.get('/:id', getWorkflowHandler);
router.post('/:id/nodes', addNodeHandler);
router.post('/:id/edges', addEdgeHandler);
router.post('/:id/publish', publishWorkflowHandler);
router.post('/:id/trigger', triggerWorkflowHandler);

router.get('/instances/list', listWorkflowInstancesHandler);
router.get('/instances/:id', getWorkflowInstanceHandler);

export default router;
