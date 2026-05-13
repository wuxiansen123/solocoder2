const express = require('express');
const multer = require('multer');
const { authMiddleware } = require('../middleware');
const integrationController = require('../controllers/integrationController');

const router = express.Router();
const upload = multer({ dest: 'uploads/temp/' });

router.use(authMiddleware);

router.get('/forms/:formId/webhook-logs', integrationController.getWebhookLogs);

router.post('/forms/:formId/scheduled-exports', integrationController.createScheduledExport);
router.put('/scheduled-exports/:exportId', integrationController.updateScheduledExport);
router.delete('/scheduled-exports/:exportId', integrationController.deleteScheduledExport);
router.post('/scheduled-exports/:exportId/run', integrationController.runExportNow);
router.get('/scheduled-exports/:exportId/logs', integrationController.getExportLogs);

router.post('/teams/:teamId/api-tokens', integrationController.createApiToken);
router.get('/teams/:teamId/api-tokens', integrationController.getTeamTokens);
router.delete('/teams/:teamId/api-tokens/:tokenId', integrationController.revokeToken);

router.post('/forms/:formId/import/preview', upload.single('file'), integrationController.previewImport);
router.post('/forms/:formId/import', upload.single('file'), integrationController.executeImport);
router.get('/forms/:formId/import-history', integrationController.getImportHistory);
router.get('/imports/:importId', integrationController.getImportRecord);

module.exports = router;
