const express = require('express');
const formController = require('../controllers/formController');
const { protect } = require('../middleware');

const router = express.Router();

router.use(protect);

router.get('/teams/:teamId/forms', formController.getTeamForms);
router.post('/teams/:teamId/forms', formController.createForm);

router.get('/forms/:formId', formController.getFormById);
router.put('/forms/:formId', formController.updateForm);
router.delete('/forms/:formId', formController.deleteForm);

router.post('/forms/:formId/publish', formController.publishForm);
router.post('/forms/:formId/close', formController.closeForm);
router.post('/forms/:formId/edit', formController.startEditingPublishedForm);

router.get('/forms/:formId/versions', formController.getFormVersions);
router.put('/forms/:formId/theme', formController.updateThemeConfig);

module.exports = router;
