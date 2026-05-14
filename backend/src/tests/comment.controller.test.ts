import { Request, Response } from 'express';
import * as commentController from '../controllers/commentController';

jest.mock('../models', () => ({
  DocumentComment: {
    findAll: jest.fn(),
    create: jest.fn(),
    findByPk: jest.fn(),
    update: jest.fn()
  },
  TeamMember: {
    findAll: jest.fn()
  }
}));

const mockRequest = (overrides: any = {}): Request => ({
  params: {},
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

describe('Comment Controller', () => {
  describe('getDocumentComments', () => {
    it('should return comments for a document', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1' }
      });
      const res = mockResponse();

      const mockComments = [
        {
          id: 'c-1',
          content: '测试评论',
          created_at: '2024-01-01',
          commenter: { id: 'user-1', name: '用户1' },
          replies: []
        }
      ];

      const DocumentComment = require('../models').DocumentComment;
      DocumentComment.findAll.mockResolvedValue(mockComments);

      await commentController.getDocumentComments(req, res);

      expect(res.status).toHaveBeenCalledWith(200);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { comments: mockComments }
      });
    });
  });

  describe('createComment', () => {
    it('should create a document-level comment', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1' },
        body: {
          content: '这是一条文档评论',
          commentType: 'document'
        }
      });
      const res = mockResponse();

      const mockComment = {
        id: 'c-1',
        content: '这是一条文档评论',
        comment_type: 'document',
        created_by: 'user-1'
      };

      const DocumentComment = require('../models').DocumentComment;
      DocumentComment.create.mockResolvedValue(mockComment);

      await commentController.createComment(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
      expect(res.json).toHaveBeenCalledWith({
        success: true,
        data: { comment: mockComment }
      });
    });

    it('should create a paragraph-level comment with anchor', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1' },
        body: {
          content: '这段需要修改',
          commentType: 'paragraph',
          anchorBlockId: 'block-1',
          anchorStartOffset: 0,
          anchorEndOffset: 10,
          anchorText: '被评论的文字'
        }
      });
      const res = mockResponse();

      const mockComment = {
        id: 'c-2',
        comment_type: 'paragraph',
        anchor_block_id: 'block-1'
      };

      const DocumentComment = require('../models').DocumentComment;
      DocumentComment.create.mockResolvedValue(mockComment);

      await commentController.createComment(req, res);

      expect(res.status).toHaveBeenCalledWith(201);
    });
  });

  describe('resolveComment', () => {
    it('should mark comment as resolved', async () => {
      const req = mockRequest({
        params: { documentId: 'doc-1', commentId: 'c-1' },
        body: { resolved: true }
      });
      const res = mockResponse();

      const mockComment = {
        id: 'c-1',
        is_resolved: false,
        save: jest.fn()
      };

      const DocumentComment = require('../models').DocumentComment;
      DocumentComment.findByPk.mockResolvedValue(mockComment);

      await commentController.resolveComment(req, res);

      expect(mockComment.is_resolved).toBe(true);
      expect(mockComment.save).toHaveBeenCalled();
    });
  });
});
