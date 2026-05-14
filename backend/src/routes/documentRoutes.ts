import { Router } from 'express';
import multer from 'multer';
import path from 'path';
import { v4 as uuidv4 } from 'uuid';
import {
  getDocumentTree,
  createDocument,
  getDocument,
  updateDocument,
  deleteDocument,
  restoreDocument,
  permanentlyDeleteDocument,
  getTrash,
  getStarredDocuments,
  toggleStar,
  getRecentDocuments,
  getDocumentVersions,
  restoreVersion,
  moveDocument,
  getTags,
  createTag,
  updateTag,
  deleteTag,
  addTagToDocument,
  removeTagFromDocument,
} from '../controllers/documentController';
import { authenticate } from '../middleware/auth';
import {
  importMarkdown,
  exportMarkdown,
  exportPDF,
  exportKnowledgeBase,
  getExportStatus,
  downloadExport,
} from '../controllers/importExportController';
import { searchDocuments, getSearchSuggestions } from '../controllers/searchController';
import { optimizedSearchController } from '../controllers/optimizedSearchController';

const storage = multer.diskStorage({
  destination: (req, file, cb) => {
    const uploadDir = path.join(process.cwd(), 'uploads', 'imports');
    cb(null, uploadDir);
  },
  filename: (req, file, cb) => {
    const ext = path.extname(file.originalname);
    cb(null, `${uuidv4()}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 50 * 1024 * 1024 },
});

const router = Router();

router.use(authenticate);

router.get('/:teamId/tree', getDocumentTree);
router.get('/:teamId/starred', getStarredDocuments);
router.get('/:teamId/recent', getRecentDocuments);
router.get('/:teamId/trash', getTrash);

router.get('/:teamId/search', optimizedSearchController.search.bind(optimizedSearchController));
router.get('/:teamId/search/suggestions', optimizedSearchController.searchSuggestions.bind(optimizedSearchController));
router.post('/:teamId/search/reindex', optimizedSearchController.reindexAll.bind(optimizedSearchController));

router.get('/:teamId/tags', getTags);
router.post('/:teamId/tags', createTag);
router.put('/:teamId/tags/:tagId', updateTag);
router.delete('/:teamId/tags/:tagId', deleteTag);

router.post('/:teamId/documents', createDocument);
router.post('/:teamId/documents/import', upload.single('file'), importMarkdown);

router.get('/:teamId/documents/:documentId', getDocument);
router.put('/:teamId/documents/:documentId', updateDocument);
router.delete('/:teamId/documents/:documentId', deleteDocument);
router.post('/:teamId/documents/:documentId/move', moveDocument);
router.post('/:teamId/documents/:documentId/star', toggleStar);

router.post('/:teamId/documents/:documentId/restore', restoreDocument);
router.delete('/:teamId/documents/:documentId/permanent', permanentlyDeleteDocument);

router.get('/:teamId/documents/:documentId/versions', getDocumentVersions);
router.post('/:teamId/documents/:documentId/versions/:versionId/restore', restoreVersion);

router.post('/:teamId/documents/:documentId/tags/:tagId', addTagToDocument);
router.delete('/:teamId/documents/:documentId/tags/:tagId', removeTagFromDocument);

router.get('/:teamId/documents/:documentId/export/markdown', exportMarkdown);
router.post('/:teamId/documents/:documentId/export/pdf', exportPDF);
router.post('/:teamId/export/knowledge-base', exportKnowledgeBase);

router.get('/exports/:taskId', getExportStatus);
router.get('/exports/:taskId/download', downloadExport);

export default router;
