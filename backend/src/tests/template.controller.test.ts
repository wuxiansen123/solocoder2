import { Request, Response } from 'express';
import * as templateController from '../controllers/templateController';

jest.mock('../models', () => ({
  DocumentTemplate: {
    findAll: jest.fn(),
    findByPk: jest.fn(),
    create: jest.fn()
  },
  Document: {
    findByPk: jest.fn()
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

describe('Template Controller', () => {
  describe('getTemplates', () => {
    it('should return public and team templates', async () => {
      const req = mockRequest({
        query: { teamId: 'team-1' }
      });
      const res = mockResponse();

      const mockTemplates = [
        {
          id: 't-1',
          name: '会议纪要',
          template_type: 'public',
          category: '会议'
        },
        {
          id: 't-2',
          name: '团队计划',
          template_type: 'team',
          category: '项目'
        }
      ];

      const DocumentTemplate = require('../models').DocumentTemplate;
      DocumentTemplate.findAll.mockResolvedValue(mockTemplates);

      await templateController.getTemplates(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
        success: true,
        data: expect.objectContaining({
          templates: mockTemplates,
          categories: expect.arrayContaining(['会议', '项目'])
        })
      }));
    });
  });

  describe('createDocumentFromTemplate', () => {
    it('should create a document from template', async () => {
      const req = mockRequest({
        params: { templateId: 't-1' },
        body: {
          teamId: 'team-1',
          parentId: 'doc-1'
        }
      });
      const res = mockResponse();

      const mockTemplate = {
        id: 't-1',
        name: '会议纪要',
        content: '{"blocks":[]}',
        source_document_id: 'source-doc'
      };

      const mockDocument = {
        id: 'doc-2',
        title: '会议纪要',
        content: '{"blocks":[]}',
        source_template_id: 't-1'
      };

      const DocumentTemplate = require('../models').DocumentTemplate;
      const Document = require('../models').Document;
      DocumentTemplate.findByPk.mockResolvedValue(mockTemplate);
      Document.create.mockResolvedValue(mockDocument);

      await templateController.createDocumentFromTemplate(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { document: mockDocument }
      });
    });
  });

  describe('saveAsTemplate', () => {
    it('should save document as template', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1' },
        body: {
          name: '我的模板',
          description: '模板描述',
          category: '项目'
        }
      });
      const res = mockResponse();

      const mockDocument = {
        id: 'doc-1',
        title: '文档标题',
        content: '{"blocks":[]}',
        team_id: 'team-1'
      };

      const mockTemplate = {
        id: 't-new',
        name: '我的模板',
        source_document_id: 'doc-1'
      };

      const Document = require('../models').Document;
      const DocumentTemplate = require('../models').DocumentTemplate;
      Document.findByPk.mockResolvedValue(mockDocument);
      DocumentTemplate.create.mockResolvedValue(mockTemplate);

      await templateController.saveAsTemplate(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: mockTemplate
      });
    });
  });
});
