const express = require('express');
const exportController = require('../controllers/exportController');
const { protect } = require('../middleware');

const router = express.Router();

router.use(protect);

router.get('/forms/:formId/export/stats', exportController.getExportStats);
router.get('/forms/:formId/export/csv', exportController.exportToCSV);
router.get('/forms/:formId/export/excel', exportController.exportToExcel);

module.exports = router;
