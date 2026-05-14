import { Router } from 'express';
import {
  setDocumentPermission,
  setChildDocumentsPermission,
  getDocumentPermissions,
  removeDocumentPermission,
  checkDocumentAccess,
  createShareLink,
  getShareLinks,
  updateShareLink,
  deleteShareLink,
  accessSharedDocument,
} from '../controllers/permissionController';
import { authenticate } from '../middleware/auth';

const router = Router();

router.post('/share/:shareToken/access', accessSharedDocument);

router.use(authenticate);

router.get('/:teamId/documents/:documentId/access', checkDocumentAccess);
router.get('/:teamId/documents/:documentId/permissions', getDocumentPermissions);
router.post('/:teamId/documents/:documentId/permissions', setDocumentPermission);
router.post('/:teamId/documents/:documentId/permissions/bulk-children', setChildDocumentsPermission);
router.delete('/:teamId/documents/:documentId/permissions/:permissionId', removeDocumentPermission);

router.get('/:teamId/documents/:documentId/shares', getShareLinks);
router.post('/:teamId/documents/:documentId/shares', createShareLink);
router.put('/:teamId/documents/:documentId/shares/:shareId', updateShareLink);
router.delete('/:teamId/documents/:documentId/shares/:shareId', deleteShareLink);

export default router;
