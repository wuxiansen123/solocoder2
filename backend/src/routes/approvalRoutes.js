const express = require('express');
const { authMiddleware } = require('../middleware');
const approvalController = require('../controllers/approvalController');

const router = express.Router();

router.use(authMiddleware);

router.get('/submissions/pending', approvalController.getMyPendingApprovals);
router.get('/forms/:formId/approval-flow', approvalController.getApprovalFlow);
router.post('/forms/:formId/approval-flow', approvalController.createApprovalFlow);
router.put('/forms/:formId/approval-flow', approvalController.updateApprovalFlow);
router.delete('/forms/:formId/approval-flow', approvalController.deleteApprovalFlow);

router.post('/submissions/:submissionId/approve', approvalController.approveSubmission);
router.post('/submissions/:submissionId/reject', approvalController.rejectSubmission);
router.post('/submissions/:submissionId/transfer', approvalController.transferApproval);
router.post('/submissions/:submissionId/resubmit', approvalController.resubmitSubmission);
router.get('/submissions/:submissionId/approval-logs', approvalController.getApprovalLogs);

module.exports = router;
