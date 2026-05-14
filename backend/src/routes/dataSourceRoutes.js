const express = require('express');
const { authenticateToken } = require('../middleware');
const dataSourceController = require('../controllers/dataSourceController');

const router = express.Router();

router.use(authenticateToken);

router.get('/', dataSourceController.getAll);
router.post('/', dataSourceController.create);
router.post('/test-connection', dataSourceController.testConnectionConfig);

router.get('/:id', dataSourceController.getById);
router.put('/:id', dataSourceController.update);
router.delete('/:id', dataSourceController.remove);
router.post('/:id/test', dataSourceController.testConnection);
router.post('/:id/query', dataSourceController.executeQuery);

router.get('/:id/templates', dataSourceController.getQueryTemplates);
router.post('/:id/templates', dataSourceController.createQueryTemplate);

module.exports = router;
