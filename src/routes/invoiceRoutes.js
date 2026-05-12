const express = require('express');
const router = express.Router();
const invoiceController = require('../controllers/invoiceController');
const { authMiddleware, requireAdmin, requireFinance } = require('../middleware');

router.get('/me', authMiddleware, invoiceController.getUserInvoices);
router.get('/:invoiceId', authMiddleware, invoiceController.getInvoiceById);

router.get('/', authMiddleware, requireFinance, invoiceController.getAllInvoices);
router.get('/stats/revenue', authMiddleware, requireFinance, invoiceController.getRevenueStatistics);

module.exports = router;
