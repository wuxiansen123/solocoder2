const { Op } = require('sequelize');
const { AuditLog, User } = require('../models');
const logger = require('../utils/logger');

class AuditService {
  constructor() {
    this.batchBuffer = [];
    this.batchSize = 20;
    this.batchTimeoutMs = 5000;
    this.flushTimer = null;
  }

  async log(action, data, req = null) {
    const logEntry = {
      actorId: data.actorId,
      actorType: data.actorType || 'user',
      action,
      targetType: data.targetType,
      targetId: data.targetId,
      boardId: data.boardId,
      teamId: data.teamId,
      changes: data.changes,
      metadata: data.metadata || {},
      ipAddress: req?.ip || data.ipAddress,
      userAgent: req?.headers?.['user-agent'] || data.userAgent,
      createdAt: new Date(),
    };

    this.batchBuffer.push(logEntry);

    if (this.batchBuffer.length >= this.batchSize) {
      await this.flush();
    } else if (!this.flushTimer) {
      this.flushTimer = setTimeout(() => this.flush(), this.batchTimeoutMs);
    }
  }

  async flush() {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }

    if (this.batchBuffer.length === 0) {
      return;
    }

    const entries = [...this.batchBuffer];
    this.batchBuffer = [];

    try {
      await AuditLog.bulkCreate(entries);
      logger.info(`[Audit] Flushed ${entries.length} audit logs`);
    } catch (err) {
      logger.error('Failed to flush audit logs:', err);
      this.batchBuffer.push(...entries);
    }
  }

  logCardCreate(card, userId, req = null) {
    return this.log('card_created', {
      actorId: userId,
      targetType: 'card',
      targetId: card.id,
      boardId: card.boardId,
      changes: {
        from: null,
        to: {
          title: card.title,
          description: card.description,
          priority: card.priority,
          columnId: card.columnId,
          assigneeId: card.assigneeId,
        },
      },
    }, req);
  }

  logCardUpdate(card, oldData, userId, req = null) {
    const changes = {};
    const fields = ['title', 'description', 'priority', 'assigneeId', 'dueDate'];

    for (const field of fields) {
      const oldVal = oldData[field];
      const newVal = card[field];
      
      if (oldVal !== newVal) {
        changes[field] = { from: oldVal, to: newVal };
      }
    }

    if (Object.keys(changes).length === 0) {
      return;
    }

    return this.log('card_updated', {
      actorId: userId,
      targetType: 'card',
      targetId: card.id,
      boardId: card.boardId,
      changes,
    }, req);
  }

  logCardMove(card, oldColumnId, userId, req = null) {
    return this.log('card_moved', {
      actorId: userId,
      targetType: 'card',
      targetId: card.id,
      boardId: card.boardId,
      changes: {
        columnId: {
          from: oldColumnId,
          to: card.columnId,
        },
      },
    }, req);
  }

  logCardDelete(card, userId, req = null) {
    return this.log('card_deleted', {
      actorId: userId,
      targetType: 'card',
      targetId: card.id,
      boardId: card.boardId,
      changes: {
        from: {
          title: card.title,
          columnId: card.columnId,
        },
        to: null,
      },
    }, req);
  }

  logFileUpload(attachment, userId, req = null) {
    return this.log('file_uploaded', {
      actorId: userId,
      targetType: 'attachment',
      targetId: attachment.id,
      boardId: attachment.cardId ? null : null,
      changes: {
        name: attachment.originalName,
        size: attachment.fileSize,
        mimeType: attachment.mimeType,
      },
    }, req);
  }

  async getLogs(filters = {}, pagination = { page: 1, limit: 50 }) {
    const { page, limit } = pagination;
    const offset = (page - 1) * limit;

    const where = {};

    if (filters.targetType) {
      where.targetType = filters.targetType;
    }

    if (filters.targetId) {
      where.targetId = filters.targetId;
    }

    if (filters.actorId) {
      where.actorId = filters.actorId;
    }

    if (filters.action) {
      where.action = filters.action;
    }

    if (filters.boardId) {
      where.boardId = filters.boardId;
    }

    if (filters.teamId) {
      where.teamId = filters.teamId;
    }

    if (filters.startDate || filters.endDate) {
      where.createdAt = {};
      if (filters.startDate) {
        where.createdAt[Op.gte] = new Date(filters.startDate);
      }
      if (filters.endDate) {
        where.createdAt[Op.lte] = new Date(filters.endDate);
      }
    }

    const { count, rows } = await AuditLog.findAndCountAll({
      where,
      include: [
        {
          model: User,
          as: 'actor',
          attributes: ['id', 'name', 'email'],
          required: false,
        },
      ],
      order: [['createdAt', 'DESC']],
      offset,
      limit,
    });

    return {
      logs: rows,
      pagination: {
        page,
        limit,
        total: count,
        totalPages: Math.ceil(count / limit),
      },
    };
  }

  async getCardLogs(cardId, pagination = { page: 1, limit: 50 }) {
    return this.getLogs(
      { targetType: 'card', targetId: cardId },
      pagination
    );
  }

  async getBoardLogs(boardId, pagination = { page: 1, limit: 50 }) {
    return this.getLogs({ boardId }, pagination);
  }

  async cleanOldLogs(retentionDays = 90) {
    const cutoffDate = new Date();
    cutoffDate.setDate(cutoffDate.getDate() - retentionDays);

    const deleted = await AuditLog.destroy({
      where: {
        createdAt: {
          [Op.lt]: cutoffDate,
        },
      },
    });

    logger.info(`[Audit] Cleaned ${deleted} old audit logs (older than ${retentionDays} days)`);
    return deleted;
  }
}

const auditService = new AuditService();

process.on('SIGINT', async () => {
  await auditService.flush();
  process.exit(0);
});

process.on('SIGTERM', async () => {
  await auditService.flush();
  process.exit(0);
});

module.exports = auditService;
