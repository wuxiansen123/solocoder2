const express = require('express');
const authMiddleware = require('../middleware/auth');
const analyticsController = require('../controllers/analyticsController');

const router = express.Router();

router.get('/annotations', authMiddleware.authenticate, analyticsController.listAnnotations);
router.post('/annotations', authMiddleware.authenticate, analyticsController.createAnnotation);
router.put('/annotations/:id', authMiddleware.authenticate, analyticsController.updateAnnotation);
router.delete('/annotations/:id', authMiddleware.authenticate, analyticsController.deleteAnnotation);

router.post('/adhoc-query', authMiddleware.authenticate, analyticsController.executeAdhocQuery);
router.get('/adhoc-history', authMiddleware.authenticate, analyticsController.listAdhocQueryHistory);
router.patch('/adhoc-history/:id/save', authMiddleware.authenticate, analyticsController.saveAdhocQuery);

module.exports = router;
