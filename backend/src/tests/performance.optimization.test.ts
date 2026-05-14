import { describe, it, expect, beforeEach, jest } from '@jest/globals';
import { Op } from 'sequelize';

jest.mock('../models', () => ({
  Document: {
    findAll: jest.fn(),
    findByPk: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    destroy: jest.fn(),
    findAndCountAll: jest.fn()
  },
  DocumentVersion: {
    findAll: jest.fn(),
    findByPk: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    destroy: jest.fn(),
    findOne: jest.fn(),
    findAndCountAll: jest.fn()
  },
  Operation: {
    findAll: jest.fn(),
    create: jest.fn(),
    bulkCreate: jest.fn(),
    count: jest.fn(),
    destroy: jest.fn()
  },
  Notification: {
    findAll: jest.fn(),
    findOne: jest.fn(),
    count: jest.fn(),
    create: jest.fn(),
    update: jest.fn()
  },
  DocumentComment: {
    findAll: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn(),
    update: jest.fn(),
    count: jest.fn()
  }
}));

jest.mock('../config/redis', () => ({
  get: jest.fn(),
  setex: jest.fn(),
  del: jest.fn(),
  rpush: jest.fn(),
  lpop: jest.fn(),
  llen: jest.fn(),
  lrange: jest.fn(),
  ltrim: jest.fn(),
  expire: jest.fn(),
  ttl: jest.fn(),
  keys: jest.fn(),
  publish: jest.fn()
}));

const redis = require('../config/redis');
const {
  versionController
} = require('../controllers/versionController');
const {
  optimizedNotificationController
} = require('../controllers/optimizedNotificationController');
const {
  dashboardCacheService
} = require('../services/dashboardCacheService');
const {
  documentTreeCacheService
} = require('../services/documentTreeCacheService');

describe('性能优化测试', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('版本存储架构优化', () => {
    it('应该只存储操作记录而不是全量快照', async () => {
      const mockVersion = { id: 'v1', version: 1, save: jest.fn() };
      const DocumentVersion = require('../models').DocumentVersion;
      const Operation = require('../models').Operation;

      DocumentVersion.create.mockResolvedValue(mockVersion);
      DocumentVersion.findOne.mockResolvedValue({ version: 0 });
      DocumentVersion.findAndCountAll.mockResolvedValue({ count: 0, rows: [] });
      Operation.bulkCreate.mockResolvedValue([]);
      redis.del.mockResolvedValue(1);

      const mockOperations = [
        { opType: 'insert', blockId: 'b1', content: 'test', blockType: 'paragraph' },
        { opType: 'format', blockId: 'b1', properties: { bold: true } }
      ];

      const req = {
        params: {},
        body: {
          documentId: 'doc1',
          operations: mockOperations
        },
        user: { id: 'user1' }
      };

      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      await versionController.createVersion(req, res);

      expect(DocumentVersion.create).toHaveBeenCalledWith(
        expect.objectContaining({
          operationsCount: 2,
          isIncremental: true
        })
      );

      expect(Operation.bulkCreate).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({ operationType: 'insert' }),
          expect.objectContaining({ operationType: 'format' })
        ])
      );
    });

    it('应该使用服务端回放获取版本内容', async () => {
      const DocumentVersion = require('../models').DocumentVersion;
      const Operation = require('../models').Operation;

      DocumentVersion.findOne.mockResolvedValue({ id: 'v1', version: 5, save: jest.fn() });
      Operation.findAll.mockResolvedValue([
        { operationType: 'add_block', operationData: { opType: 'add_block', blockId: 'b1', blockType: 'paragraph', content: 'test' } },
        { operationType: 'insert', operationData: { opType: 'insert', blockId: 'b1', content: 'updated' } }
      ]);

      const req = {
        params: { documentId: 'doc1', versionId: 'v1' }
      };

      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      await versionController.getVersionContent(req, res);

      expect(res.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: true,
          data: expect.objectContaining({
            blocks: expect.any(Array)
          })
        })
      );
    });
  });

  describe('通知系统优化', () => {
    it('应该使用游标分页而不是offset分页', async () => {
      const Notification = require('../models').Notification;

      Notification.findAll.mockResolvedValue([
        { id: 100, title: '测试1', createdAt: new Date() },
        { id: 99, title: '测试2', createdAt: new Date() }
      ]);
      Notification.count.mockResolvedValue(50);

      const req = {
        user: { id: 'user1' },
        query: { cursor: '100', limit: '20' }
      };

      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      await optimizedNotificationController.getNotifications(req, res);

      expect(Notification.findAll).toHaveBeenCalledWith(
        expect.objectContaining({
          where: expect.objectContaining({
            id: expect.objectContaining({
              [Op.lt]: 100
            })
          })
        })
      );
    });

    it('应该缓存未读通知计数', async () => {
      const Notification = require('../models').Notification;

      redis.get.mockResolvedValueOnce(null);
      Notification.count.mockResolvedValue(5);

      const req = { user: { id: 'user1' } };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      await optimizedNotificationController.getUnreadCount(req, res);

      expect(redis.setex).toHaveBeenCalledWith(
        expect.stringContaining('user1'),
        30,
        '5'
      );
    });
  });

  describe('缓存优化', () => {
    it('应该从缓存返回文档树数据', async () => {
      const cachedData = [{ id: 'd1', title: '测试文档' }];
      redis.get.mockResolvedValueOnce(JSON.stringify(cachedData));

      const result = await documentTreeCacheService.getDocumentTree('team1');

      const Document = require('../models').Document;
      expect(Document.findAll).not.toHaveBeenCalled();
      expect(result).toEqual(cachedData);
    });

    it('应该在缓存未命中时查询数据库并缓存', async () => {
      const dbData = [{ id: 'd1', title: '测试文档', get: () => ({ id: 'd1', title: '测试文档' }) }];
      redis.get.mockResolvedValueOnce(null);
      
      const Document = require('../models').Document;
      Document.findAll.mockResolvedValue(dbData);
      redis.setex.mockResolvedValueOnce('OK');

      await documentTreeCacheService.getDocumentTree('team1');

      expect(Document.findAll).toHaveBeenCalled();
      expect(redis.setex).toHaveBeenCalled();
    });
  });

  describe('仪表盘预聚合', () => {
    it('应该从缓存返回预聚合数据', async () => {
      const cachedStats = {
        totalDocuments: 100,
        newThisWeek: 10,
        activeContributors: 20,
        totalEdits: 1000
      };
      redis.get.mockResolvedValueOnce(JSON.stringify(cachedStats));

      const result = await dashboardCacheService.getTeamDashboard('team1');

      expect(result).toEqual(cachedStats);
    });

    it('应该计算连续编辑天数', async () => {
      const Operation = require('../models').Operation;
      const today = new Date();
      const yesterday = new Date(today);
      yesterday.setDate(yesterday.getDate() - 1);
      const twoDaysAgo = new Date(today);
      twoDaysAgo.setDate(twoDaysAgo.getDate() - 2);

      Operation.findAll.mockResolvedValue([
        { get: () => ({ date: today.toISOString().split('T')[0] }) },
        { get: () => ({ date: yesterday.toISOString().split('T')[0] }) },
        { get: () => ({ date: twoDaysAgo.toISOString().split('T')[0] }) }
      ]);
      redis.get.mockResolvedValueOnce(null);

      const Document = require('../models').Document;
      Document.findAll.mockResolvedValue([{ id: 'd1' }]);
      Document.count.mockResolvedValue(10);
      Operation.count.mockResolvedValue(100);

      await dashboardCacheService.getPersonalContribution('team1', 'user1');

      expect(redis.setex).toHaveBeenCalled();
    });
  });

  describe('数据库查询优化', () => {
    it('版本列表应该只查询必要字段', async () => {
      const DocumentVersion = require('../models').DocumentVersion;
      DocumentVersion.findAndCountAll.mockResolvedValue({ count: 5, rows: [] });
      redis.get.mockResolvedValueOnce(null);
      redis.setex.mockResolvedValueOnce('OK');

      const req = {
        params: { documentId: 'doc1' },
        query: { page: '1', limit: '20' }
      };
      const res = {
        status: jest.fn().mockReturnThis(),
        json: jest.fn()
      };

      await versionController.getVersions(req, res);

      expect(DocumentVersion.findAndCountAll).toHaveBeenCalledWith(
        expect.objectContaining({
          attributes: expect.arrayContaining([
            'id', 'version', 'summary', 'createdAt', 'createdBy', 'operationsCount', 'isMerged'
          ])
        })
      );
    });
  });
});
