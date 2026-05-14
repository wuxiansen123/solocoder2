import { Request, Response } from 'express';
import * as versionController from '../controllers/versionController';

jest.mock('../models', () => ({
  Document: { findByPk: jest.fn() },
  DocumentVersion: {
    findAll: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn(),
    count: jest.fn(),
    findOne: jest.fn(),
    destroy: jest.fn()
  }
}));

const mockRequest = (overrides: any = {}): Request => ({
  params: {},
  query: {},
  body: {},
  user: { id: 'user-1' },
  ...overrides
} as unknown as Request);

const mockResponse = (): Response => {
  const res: any = {};
  res.status = jest.fn().mockReturnValue(res);
  res.json = jest.fn().mockReturnValue(res);
  return res;
};

describe('Version Controller', () => {
  describe('getDocumentVersions', () => {
    it('should return versions for a document', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1' },
        query: { limit: '20', offset: '0' }
      });
      const res = mockResponse();

      const mockVersions = [
        {
          id: 'v-1',
          version: 1,
          summary: '创建文档',
          created_at: '2024-01-01',
          creator: { id: 'user-1', name: '用户1' }
        }
      ];

      const DocumentVersion = require('../models').DocumentVersion;
      DocumentVersion.findAll.mockResolvedValue(mockVersions);

      await versionController.getDocumentVersions(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { versions: mockVersions }
      });
    });

    it('should handle errors gracefully', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1' }
      });
      const res = mockResponse();

      const DocumentVersion = require('../models').DocumentVersion;
      DocumentVersion.findAll.mockRejectedValue(new Error('DB Error'));

      await versionController.getDocumentVersions(req, res);

      expect(res.status).toHaveBeenCalledWith(500);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: '获取版本历史失败'
      });
    });
  });

  describe('restoreVersion', () => {
    it('should restore a version', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1', versionId: 'v-1' }
      });
      const res = mockResponse();

      const mockVersion = {
        id: 'v-1',
        version: 1,
        document_id: 'doc-1',
        operations: [{ opType: 'insert', blockId: 'b-1', content: 'test' }]
      };

      const mockDocument = {
        id: 'doc-1',
        content: '{}',
        save: jest.fn()
      };

      const DocumentVersion = require('../models').DocumentVersion;
      const Document = require('../models').Document;
      DocumentVersion.findByPk.mockResolvedValue(mockVersion);
      Document.findByPk.mockResolvedValue(mockDocument);

      await versionController.restoreVersion(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { restored: true, versionId: 'v-1' }
      });
    });

    it('should return error if version not found', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1', versionId: 'v-999' }
      });
      const res = mockResponse();

      const DocumentVersion = require('../models').DocumentVersion;
      DocumentVersion.findByPk.mockResolvedValue(null);

      await versionController.restoreVersion(req, res);

      expect(res.status).toHaveBeenCalledWith(404);
      expect(res.json).toHaveBeenCalledWith({
        success: false,
        message: '版本不存在'
      });
    });
  });
});
