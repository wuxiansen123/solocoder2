const automationService = require('../services/automationService');
const auditService = require('../services/auditService');
const { TeamMember, Board } = require('../models');
const { Op } = require('sequelize');

exports.createRule = async (req, res) => {
  try {
    const userId = req.user.id;
    const { teamId, boardId, name, description, isEnabled, priority, triggerType, triggerConfig, conditions, actions } = req.body;

    let authorized = false;

    if (boardId) {
      const board = await Board.findByPk(boardId);
      if (!board) {
        return res.status(404).json({
          success: false,
          error: '看板不存在',
        });
      }

      const member = await TeamMember.findOne({
        where: { teamId: board.teamId, userId },
      });
      authorized = member && member.role === 'admin';
    } else if (teamId) {
      const member = await TeamMember.findOne({
        where: { teamId, userId },
      });
      authorized = member && member.role === 'admin';
    }

    if (!authorized) {
      return res.status(403).json({
        success: false,
        error: '只有团队管理员可以创建自动化规则',
      });
    }

    const rule = await automationService.createRule(userId, {
      teamId,
      boardId,
      name,
      description,
      isEnabled,
      priority,
      triggerType,
      triggerConfig,
      conditions,
      actions,
    });

    auditService.log('rule_created', {
      actorId: userId,
      targetType: 'automation_rule',
      targetId: rule.id,
      boardId,
      teamId,
      changes: {
        name,
        triggerType,
        priority,
      },
    }, req);

    res.status(201).json({
      success: true,
      data: { rule },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

exports.updateRule = async (req, res) => {
  try {
    const userId = req.user.id;
    const { ruleId } = req.params;
    const { name, description, isEnabled, priority, triggerType, triggerConfig, conditions, actions } = req.body;

    const updatedRule = await automationService.updateRule(ruleId, userId, {
      name,
      description,
      isEnabled,
      priority,
      triggerType,
      triggerConfig,
      conditions,
      actions,
    });

    auditService.log('rule_updated', {
      actorId: userId,
      targetType: 'automation_rule',
      targetId: updatedRule.id,
      boardId: updatedRule.boardId,
      teamId: updatedRule.teamId,
      changes: {
        name,
        isEnabled,
        priority,
      },
    }, req);

    res.json({
      success: true,
      data: { rule: updatedRule },
    });
  } catch (error) {
    if (error.message === '规则不存在') {
      return res.status(404).json({
        success: false,
        error: error.message,
      });
    }

    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

exports.deleteRule = async (req, res) => {
  try {
    const userId = req.user.id;
    const { ruleId } = req.params;

    await automationService.deleteRule(ruleId, userId);

    auditService.log('rule_deleted', {
      actorId: userId,
      targetType: 'automation_rule',
      targetId: ruleId,
    }, req);

    res.status(204).send();
  } catch (error) {
    if (error.message === '规则不存在') {
      return res.status(404).json({
        success: false,
        error: error.message,
      });
    }

    res.status(400).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getBoardRules = async (req, res) => {
  try {
    const { boardId } = req.params;
    const rules = await automationService.getBoardRules(boardId);

    res.json({
      success: true,
      data: { rules },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getTeamRules = async (req, res) => {
  try {
    const { teamId } = req.params;
    const rules = await automationService.getTeamRules(teamId);

    res.json({
      success: true,
      data: { rules },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};

exports.getRuleExecutionLogs = async (req, res) => {
  try {
    const { ruleId } = req.params;
    const { limit = 50 } = req.query;

    const logs = await automationService.getRuleExecutionLogs(ruleId, parseInt(limit, 10));

    res.json({
      success: true,
      data: { logs },
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message,
    });
  }
};
