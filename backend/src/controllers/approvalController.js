const approvalService = require('../services/approvalService');
const { successResponse } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getApprovalFlow = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const flow = await approvalService.getApprovalFlow(formId);
    successResponse(res, { flow });
  } catch (error) {
    logger.error('Get approval flow error:', error);
    next(error);
  }
};

const createApprovalFlow = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const flow = await approvalService.createApprovalFlow(
      formId,
      req.user.id,
      req.body
    );
    successResponse(res, { flow });
  } catch (error) {
    logger.error('Create approval flow error:', error);
    next(error);
  }
};

const updateApprovalFlow = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const flow = await approvalService.updateApprovalFlow(
      formId,
      req.user.id,
      req.body
    );
    successResponse(res, { flow });
  } catch (error) {
    logger.error('Update approval flow error:', error);
    next(error);
  }
};

const deleteApprovalFlow = async (req, res, next) => {
  try {
    const { formId } = req.params;
    const result = await approvalService.deleteApprovalFlow(formId, req.user.id);
    successResponse(res, result);
  } catch (error) {
    logger.error('Delete approval flow error:', error);
    next(error);
  }
};

const approveSubmission = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const { comment } = req.body;
    const result = await approvalService.approveSubmission(
      submissionId,
      req.user.id,
      comment
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Approve submission error:', error);
    next(error);
  }
};

const rejectSubmission = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const { reason } = req.body;
    const result = await approvalService.rejectSubmission(
      submissionId,
      req.user.id,
      reason
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Reject submission error:', error);
    next(error);
  }
};

const transferApproval = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const { toUserId, reason } = req.body;
    const result = await approvalService.transferApproval(
      submissionId,
      req.user.id,
      toUserId,
      reason
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Transfer approval error:', error);
    next(error);
  }
};

const resubmitSubmission = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const { data } = req.body;
    const result = await approvalService.resubmitSubmission(
      submissionId,
      req.user.id,
      data
    );
    successResponse(res, result);
  } catch (error) {
    logger.error('Resubmit submission error:', error);
    next(error);
  }
};

const getApprovalLogs = async (req, res, next) => {
  try {
    const { submissionId } = req.params;
    const logs = await approvalService.getApprovalLogs(submissionId);
    successResponse(res, { logs });
  } catch (error) {
    logger.error('Get approval logs error:', error);
    next(error);
  }
};

const getMyPendingApprovals = async (req, res, next) => {
  try {
    const { teamId } = req.query;
    const submissions = await approvalService.getUserPendingApprovals(
      req.user.id,
      teamId
    );
    successResponse(res, { submissions });
  } catch (error) {
    logger.error('Get pending approvals error:', error);
    next(error);
  }
};

module.exports = {
  getApprovalFlow,
  createApprovalFlow,
  updateApprovalFlow,
  deleteApprovalFlow,
  approveSubmission,
  rejectSubmission,
  transferApproval,
  resubmitSubmission,
  getApprovalLogs,
  getMyPendingApprovals,
};
