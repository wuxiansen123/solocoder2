const express = require('express');
const authMiddleware = require('../middleware/auth');
const templateController = require('../controllers/templateController');

const router = express.Router();

router.get('/categories', templateController.getTemplateCategories);
router.get('/', authMiddleware.authenticate, templateController.listTemplates);
router.get('/:id', authMiddleware.authenticate, templateController.getTemplate);
router.post('/', authMiddleware.authenticate, templateController.createTemplate);
router.put('/:id', authMiddleware.authenticate, templateController.updateTemplate);
router.delete('/:id', authMiddleware.authenticate, templateController.deleteTemplate);

router.post('/export/:dashboardId', authMiddleware.authenticate, templateController.exportDashboardToTemplate);
router.post('/import/:templateId', authMiddleware.authenticate, templateController.importTemplateToDashboard);

module.exports = router;
