const express = require('express');
const { authenticateToken } = require('../middleware');
const dashboardController = require('../controllers/dashboardController');

const router = express.Router();

router.use(authenticateToken);

router.get('/', dashboardController.getAll);
router.post('/', dashboardController.create);

router.get('/:id', dashboardController.getById);
router.put('/:id', dashboardController.update);
router.delete('/:id', dashboardController.remove);

router.post('/:dashboardId/charts', dashboardController.createChart);
router.put('/charts/:chartId', dashboardController.updateChart);
router.delete('/charts/:chartId', dashboardController.deleteChart);
router.post('/charts/:chartId/data', dashboardController.getChartData);

router.post('/:dashboardId/data', dashboardController.getDashboardAllChartsData);

module.exports = router;
