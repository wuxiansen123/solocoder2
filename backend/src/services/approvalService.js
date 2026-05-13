const {
  Form,
  Submission,
  ApprovalFlow,
  ApprovalNode,
  ApprovalLog,
  User,
  TeamMember,
} = require('../models');
const { AppError } = require('../middleware/errorHandler');
const logger = require('../utils/logger');

const getApprovalFlow = async (formId, versionNumber) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const flow = await ApprovalFlow.findOne({
    where: {
      formId,
      versionNumber: versionNumber || form.currentVersion,
    },
    include: [
      {
        model: ApprovalNode,
        as: 'nodes',
        order: [['level', 'ASC'], ['position', 'ASC']],
        include: [
          {
            model: User,
            as: 'approver',
            attributes: ['id', 'name', 'email'],
          },
        ],
      },
    ],
  });

  return flow;
};

const createApprovalFlow = async (formId, userId, flowData) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const existingFlow = await ApprovalFlow.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
    },
  });

  if (existingFlow) {
    throw new AppError('Approval flow already exists for this version', 400);
  }

  const flow = await ApprovalFlow.create({
    formId,
    versionNumber: form.currentVersion,
    name: flowData.name,
    description: flowData.description,
    isEnabled: flowData.isEnabled !== false,
  });

  if (flowData.nodes && flowData.nodes.length > 0) {
    await Promise.all(
      flowData.nodes.map((node, index) =>
        ApprovalNode.create({
          flowId: flow.id,
          level: node.level || index + 1,
          nodeType: node.nodeType || 'approver',
          approverType: node.approverType,
          approverId: node.approverId,
          approverRole: node.approverRole,
          timeoutHours: node.timeoutHours,
          timeoutAction: node.timeoutAction,
          conditions: node.conditions,
          config: node.config,
          position: index,
        })
      )
    );
  }

  return getApprovalFlow(formId, form.currentVersion);
};

const updateApprovalFlow = async (formId, userId, flowData) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const flow = await ApprovalFlow.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
    },
  });

  if (!flow) {
    return createApprovalFlow(formId, userId, flowData);
  }

  await flow.update({
    name: flowData.name,
    description: flowData.description,
    isEnabled: flowData.isEnabled,
  });

  await ApprovalNode.destroy({
    where: { flowId: flow.id },
  });

  if (flowData.nodes && flowData.nodes.length > 0) {
    await Promise.all(
      flowData.nodes.map((node, index) =>
        ApprovalNode.create({
          flowId: flow.id,
          level: node.level || index + 1,
          nodeType: node.nodeType || 'approver',
          approverType: node.approverType,
          approverId: node.approverId,
          approverRole: node.approverRole,
          timeoutHours: node.timeoutHours,
          timeoutAction: node.timeoutAction,
          conditions: node.conditions,
          config: node.config,
          position: index,
        })
      )
    );
  }

  return getApprovalFlow(formId, form.currentVersion);
};

const deleteApprovalFlow = async (formId, userId) => {
  const form = await Form.findByPk(formId);
  if (!form) {
    throw new AppError('Form not found', 404);
  }

  const flow = await ApprovalFlow.findOne({
    where: {
      formId,
      versionNumber: form.currentVersion,
    },
  });

  if (!flow) {
    throw new AppError('Approval flow not found', 404);
  }

  await flow.destroy();

  return { success: true };
};

const resolveApprovers = async (node, form, submitterId) => {
  const approvers = [];

  if (node.approverType === 'user' && node.approverId) {
    const user = await User.findByPk(node.approverId, {
      attributes: ['id', 'name', 'email'],
    });
    if (user) approvers.push(user.toJSON());
  } else if (node.approverType === 'role' && node.approverRole) {
    const members = await TeamMember.findAll({
      where: {
        teamId: form.teamId,
        role: node.approverRole,
      },
      include: [
        {
          model: User,
          as: 'user',
          attributes: ['id', 'name', 'email'],
        },
      ],
    });
    approvers.push(...members.map((m) => m.user.toJSON()));
  } else if (node.approverType === 'creator') {
    const creator = await User.findByPk(form.creatorId, {
      attributes: ['id', 'name', 'email'],
    });
    if (creator) approvers.push(creator.toJSON());
  }

  return approvers;
};

const startApprovalProcess = async (submissionId, req) => {
  const submission = await Submission.findByPk(submissionId, {
    include: [{ model: Form, as: 'form' }],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  const form = submission.form;

  const flow = await getApprovalFlow(form.id, submission.versionNumber);

  if (!flow || !flow.isEnabled) {
    await submission.update({
      approvalStatus: 'approved',
      approvedAt: new Date(),
      currentApprovalLevel: 0,
    });
    await ApprovalLog.create({
      submissionId,
      action: 'approve',
      level: 0,
      comment: 'Auto-approved (no approval flow configured)',
    });
    return { submission, flow: null, currentLevel: 0 };
  }

  const nodes = flow.nodes || [];
  if (nodes.length === 0) {
    await submission.update({
      approvalStatus: 'approved',
      approvedAt: new Date(),
      currentApprovalLevel: 0,
    });
    await ApprovalLog.create({
      submissionId,
      action: 'approve',
      level: 0,
      comment: 'Auto-approved (no approval nodes)',
    });
    return { submission, flow, currentLevel: 0 };
  }

  await submission.update({
    approvalStatus: 'pending_approval',
    currentApprovalLevel: 1,
  });

  await ApprovalLog.create({
    submissionId,
    action: 'submit',
    level: 1,
    comment: 'Submitted for approval',
    metadata: { submitterId: req.user?.id },
  });

  const firstNode = nodes.find((n) => n.level === 1);
  const approvers = firstNode ? await resolveApprovers(firstNode, form, submission.submitterId) : [];

  return {
    submission,
    flow,
    currentLevel: 1,
    currentApprovers: approvers,
  };
};

const approveSubmission = async (submissionId, userId, comment = '') => {
  const submission = await Submission.findByPk(submissionId, {
    include: [{ model: Form, as: 'form' }],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  if (submission.approvalStatus !== 'pending_approval') {
    throw new AppError('Submission is not pending approval', 400);
  }

  const flow = await getApprovalFlow(submission.formId, submission.versionNumber);
  if (!flow) {
    throw new AppError('Approval flow not found', 404);
  }

  const currentNode = flow.nodes?.find(
    (n) => n.level === submission.currentApprovalLevel
  );

  if (!currentNode) {
    throw new AppError('Current approval level not found', 400);
  }

  const approvers = await resolveApprovers(currentNode, submission.form, submission.submitterId);
  const isApprover = approvers.some((a) => a.id === userId);

  if (!isApprover) {
    throw new AppError('You are not authorized to approve this submission', 403);
  }

  await ApprovalLog.create({
    submissionId,
    nodeId: currentNode.id,
    approverId: userId,
    action: 'approve',
    level: currentNode.level,
    comment,
  });

  const maxLevel = Math.max(...(flow.nodes?.map((n) => n.level) || [1]));
  const nextLevel = currentNode.level + 1;

  if (nextLevel > maxLevel) {
    await submission.update({
      approvalStatus: 'approved',
      approvedAt: new Date(),
      currentApprovalLevel: maxLevel,
    });
    return { submission, completed: true };
  }

  await submission.update({
    currentApprovalLevel: nextLevel,
  });

  const nextNode = flow.nodes?.find((n) => n.level === nextLevel);
  const nextApprovers = nextNode
    ? await resolveApprovers(nextNode, submission.form, submission.submitterId)
    : [];

  return {
    submission,
    completed: false,
    nextLevel,
    nextApprovers,
  };
};

const rejectSubmission = async (submissionId, userId, reason = '') => {
  const submission = await Submission.findByPk(submissionId, {
    include: [{ model: Form, as: 'form' }],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  if (submission.approvalStatus !== 'pending_approval') {
    throw new AppError('Submission is not pending approval', 400);
  }

  const flow = await getApprovalFlow(submission.formId, submission.versionNumber);
  if (!flow) {
    throw new AppError('Approval flow not found', 404);
  }

  const currentNode = flow.nodes?.find(
    (n) => n.level === submission.currentApprovalLevel
  );

  if (!currentNode) {
    throw new AppError('Current approval level not found', 400);
  }

  const approvers = await resolveApprovers(currentNode, submission.form, submission.submitterId);
  const isApprover = approvers.some((a) => a.id === userId);

  if (!isApprover) {
    throw new AppError('You are not authorized to reject this submission', 403);
  }

  await ApprovalLog.create({
    submissionId,
    nodeId: currentNode.id,
    approverId: userId,
    action: 'reject',
    level: currentNode.level,
    comment: reason,
  });

  await submission.update({
    approvalStatus: 'rejected',
    rejectedAt: new Date(),
    rejectReason: reason,
  });

  return { submission };
};

const transferApproval = async (submissionId, fromUserId, toUserId, reason = '') => {
  const submission = await Submission.findByPk(submissionId, {
    include: [{ model: Form, as: 'form' }],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  if (submission.approvalStatus !== 'pending_approval') {
    throw new AppError('Submission is not pending approval', 400);
  }

  const flow = await getApprovalFlow(submission.formId, submission.versionNumber);
  if (!flow) {
    throw new AppError('Approval flow not found', 404);
  }

  const currentNode = flow.nodes?.find(
    (n) => n.level === submission.currentApprovalLevel
  );

  if (!currentNode) {
    throw new AppError('Current approval level not found', 400);
  }

  const approvers = await resolveApprovers(currentNode, submission.form, submission.submitterId);
  const isApprover = approvers.some((a) => a.id === fromUserId);

  if (!isApprover) {
    throw new AppError('You are not authorized to transfer this approval', 403);
  }

  const toUser = await User.findByPk(toUserId, { attributes: ['id', 'name', 'email'] });
  if (!toUser) {
    throw new AppError('Target user not found', 404);
  }

  await ApprovalLog.create({
    submissionId,
    nodeId: currentNode.id,
    approverId: fromUserId,
    action: 'transfer',
    level: currentNode.level,
    comment: reason,
    metadata: { transferredTo: toUserId },
  });

  return { submission, transferredTo: toUser };
};

const resubmitSubmission = async (submissionId, userId, updatedData = null) => {
  const submission = await Submission.findByPk(submissionId, {
    include: [{ model: Form, as: 'form' }],
  });

  if (!submission) {
    throw new AppError('Submission not found', 404);
  }

  if (submission.approvalStatus !== 'rejected') {
    throw new AppError('Only rejected submissions can be resubmitted', 400);
  }

  if (submission.submitterId && submission.submitterId !== userId) {
    throw new AppError('Only the submitter can resubmit', 403);
  }

  const updateData = {
    approvalStatus: 'pending_approval',
    currentApprovalLevel: 1,
    rejectedAt: null,
    rejectReason: null,
  };

  if (updatedData) {
    updateData.data = {
      ...submission.data,
      ...updatedData,
    };
  }

  await submission.update(updateData);

  await ApprovalLog.create({
    submissionId,
    action: 'resubmit',
    level: 1,
    comment: 'Resubmitted after rejection',
    metadata: { userId },
  });

  const flow = await getApprovalFlow(submission.formId, submission.versionNumber);
  const firstNode = flow?.nodes?.find((n) => n.level === 1);
  const approvers = firstNode
    ? await resolveApprovers(firstNode, submission.form, submission.submitterId)
    : [];

  return {
    submission,
    currentApprovers: approvers,
  };
};

const getApprovalLogs = async (submissionId) => {
  const logs = await ApprovalLog.findAll({
    where: { submissionId },
    include: [
      {
        model: User,
        as: 'approver',
        attributes: ['id', 'name', 'email'],
      },
      {
        model: ApprovalNode,
        as: 'node',
      },
    ],
    order: [['created_at', 'ASC']],
  });

  return logs;
};

const getUserPendingApprovals = async (userId, teamId = null) => {
  const forms = await Form.findAll({
    where: teamId ? { teamId } : {},
  });

  const formIds = forms.map((f) => f.id);

  const submissions = await Submission.findAll({
    where: {
      formId: formIds,
      approvalStatus: 'pending_approval',
    },
    include: [
      { model: Form, as: 'form' },
      {
        model: User,
        as: 'submitter',
        attributes: ['id', 'name', 'email'],
      },
    ],
    order: [['created_at', 'DESC']],
  });

  const pendingSubmissions = [];

  for (const submission of submissions) {
    const flow = await getApprovalFlow(submission.formId, submission.versionNumber);
    if (!flow) continue;

    const currentNode = flow.nodes?.find(
      (n) => n.level === submission.currentApprovalLevel
    );
    if (!currentNode) continue;

    const approvers = await resolveApprovers(currentNode, submission.form, submission.submitterId);
    const isApprover = approvers.some((a) => a.id === userId);

    if (isApprover) {
      pendingSubmissions.push({
        ...submission.toJSON(),
        currentLevel: submission.currentApprovalLevel,
        totalLevels: Math.max(...(flow.nodes?.map((n) => n.level) || [1])),
      });
    }
  }

  return pendingSubmissions;
};

module.exports = {
  getApprovalFlow,
  createApprovalFlow,
  updateApprovalFlow,
  deleteApprovalFlow,
  startApprovalProcess,
  approveSubmission,
  rejectSubmission,
  transferApproval,
  resubmitSubmission,
  getApprovalLogs,
  getUserPendingApprovals,
  resolveApprovers,
};
