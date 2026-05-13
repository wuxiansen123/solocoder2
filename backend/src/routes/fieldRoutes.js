const express = require('express');
const fieldController = require('../controllers/fieldController');
const { protect } = require('../middleware');

const router = express.Router();

router.use(protect);

router.get('/field-types', fieldController.getFieldTypes);

router.get('/forms/:formId/fields', fieldController.getFormFields);
router.post('/forms/:formId/fields', fieldController.createField);

router.get('/forms/:formId/fields/:fieldId', fieldController.getFormFields);
router.put('/forms/:formId/fields/:fieldId', fieldController.updateField);
router.delete('/forms/:formId/fields/:fieldId', fieldController.deleteField);
router.post('/forms/:formId/fields/:fieldId/copy', fieldController.copyField);
router.post('/forms/:formId/fields/:fieldId/move', fieldController.moveField);

router.post('/forms/:formId/fields/reorder', fieldController.reorderFields);
router.post('/forms/:formId/fields/batch', fieldController.batchUpdateFields);

module.exports = router;
