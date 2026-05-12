const express = require('express');
const router = express.Router();
const ReportController = require('../controllers/reportController');
const { authenticate } = require('../middleware/auth');

router.use(authenticate);

router.get('/dashboard', ReportController.getDashboardData);
router.get('/project/:projectId', ReportController.getProjectStatistics);
router.get('/project/:projectId/health', ReportController.calculateProjectHealthScore);

router.post('/export/project/:projectId', ReportController.createExportJob);
router.get('/export/jobs', ReportController.listExportJobs);
router.get('/export/jobs/:jobId', ReportController.getExportJobStatus);

module.exports = router;
