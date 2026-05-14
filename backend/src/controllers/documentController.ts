import { Response, NextFunction } from 'express';
import { Op, QueryTypes } from 'sequelize';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  Document,
  DocumentVersion,
  DocumentPermission,
  DocumentShare,
  DocumentTag,
  Tag,
  RecentDocument,
  TeamMember,
} from '../models';
import sequelize from '../config/database';
import { getRedisClient } from '../config/redis';
import { v4 as uuidv4 } from 'uuid';

const DOC_TREE_TTL = 5 * 60;

export const buildDocumentTree = (
  docs: any[],
  parentId: string | null = null
): any[] => {
  return docs
    .filter((d) => d.parent_id === parentId)
    .sort((a, b) => a.position - b.position)
    .map((doc) => ({
      id: doc.id,
      title: doc.title,
      parent_id: doc.parent_id,
      position: doc.position,
      is_starred: doc.is_starred,
      children: buildDocumentTree(docs, doc.id),
    }));
};

export const getDocumentTree = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;
    const cacheKey = `doc:tree:${teamId}`;

    const redis = await getRedisClient();
    const cachedTree = await redis.get(cacheKey);

    if (cachedTree) {
      return res.json({
        success: true,
        data: { tree: JSON.parse(cachedTree) },
      });
    }

    const documents = await Document.findAll({
      where: { team_id: teamId, is_deleted: false },
      attributes: ['id', 'title', 'parent_id', 'position', 'is_starred'],
      order: [['position', 'ASC']],
    });

    const tree = buildDocumentTree(documents.map((d) => d.toJSON()));

    await redis.set(cacheKey, JSON.stringify(tree), { EX: DOC_TREE_TTL });

    res.json({
      success: true,
      data: { tree },
    });
  } catch (error) {
    next(error);
  }
};

export const createDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const { title, parent_id, content } = req.body;

    const { count } = await Document.findAndCountAll({
      where: {
        team_id: teamId,
        parent_id: parent_id || null,
        is_deleted: false,
      },
    });

    const now = new Date();
    const document = await Document.create({
      team_id: teamId,
      parent_id: parent_id || null,
      title: title || '无标题文档',
      content: content || [{ id: uuidv4(), type: 'paragraph', text: '' }],
      position: count,
      created_by: req.user.id,
      last_edited_by: req.user.id,
      last_edited_at: now,
    });

    const redis = await getRedisClient();
    await redis.del(`doc:tree:${teamId}`);

    res.status(201).json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const getDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;

    const document = await Document.findOne({
      where: {
        id: documentId,
        team_id: teamId,
        is_deleted: false,
      },
      include: [
        {
          model: Tag,
          through: { attributes: [] },
          attributes: ['id', 'name', 'color'],
        },
      ],
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    if (req.user) {
      await RecentDocument.upsert({
        user_id: req.user.id,
        document_id: document.id,
        opened_at: new Date(),
      });
    }

    res.json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const updateDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId, documentId } = req.params;
    const { title, content, parent_id, position } = req.body;

    const document = await Document.findOne({
      where: {
        id: documentId,
        team_id: teamId,
        is_deleted: false,
      },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const updateData: any = {
      last_edited_by: req.user.id,
      last_edited_at: new Date(),
    };

    if (title !== undefined) updateData.title = title;
    if (content !== undefined) updateData.content = content;
    if (parent_id !== undefined) updateData.parent_id = parent_id || null;
    if (position !== undefined) updateData.position = position;

    await document.update(updateData);

    if (parent_id !== undefined || position !== undefined || title !== undefined) {
      const redis = await getRedisClient();
      await redis.del(`doc:tree:${teamId}`);
    }

    res.json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId, documentId } = req.params;

    const document = await Document.findOne({
      where: {
        id: documentId,
        team_id: teamId,
        is_deleted: false,
      },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    await document.update({
      is_deleted: true,
      deleted_at: new Date(),
      deleted_by: req.user.id,
    });

    const redis = await getRedisClient();
    await redis.del(`doc:tree:${teamId}`);

    res.json({
      success: true,
      data: { message: 'Document moved to trash' },
    });
  } catch (error) {
    next(error);
  }
};

export const restoreDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;

    const document = await Document.findOne({
      where: {
        id: documentId,
        team_id: teamId,
        is_deleted: true,
      },
    });

    if (!document) {
      throw new AppError('Document not found in trash', 404);
    }

    await document.update({
      is_deleted: false,
      deleted_at: null,
      deleted_by: null,
    });

    const redis = await getRedisClient();
    await redis.del(`doc:tree:${teamId}`);

    res.json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const permanentlyDeleteDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;

    const document = await Document.findOne({
      where: {
        id: documentId,
        team_id: teamId,
        is_deleted: true,
      },
    });

    if (!document) {
      throw new AppError('Document not found in trash', 404);
    }

    await document.destroy();

    res.json({
      success: true,
      data: { message: 'Document permanently deleted' },
    });
  } catch (error) {
    next(error);
  }
};

export const getTrash = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    const offset = (Number(page) - 1) * Number(limit);

    const { count, rows } = await Document.findAndCountAll({
      where: {
        team_id: teamId,
        is_deleted: true,
      },
      include: [
        {
          model: Document,
          as: 'parent',
          attributes: ['id', 'title'],
        },
      ],
      order: [['deleted_at', 'DESC']],
      limit: Number(limit),
      offset,
    });

    res.json({
      success: true,
      data: {
        documents: rows,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total: count,
          totalPages: Math.ceil(count / Number(limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getStarredDocuments = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;

    const documents = await Document.findAll({
      where: {
        team_id: teamId,
        is_starred: true,
        is_deleted: false,
      },
      order: [['last_edited_at', 'DESC']],
    });

    res.json({
      success: true,
      data: { documents },
    });
  } catch (error) {
    next(error);
  }
};

export const toggleStar = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;

    const document = await Document.findOne({
      where: {
        id: documentId,
        team_id: teamId,
        is_deleted: false,
      },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    await document.update({ is_starred: !document.is_starred });

    res.json({
      success: true,
      data: { is_starred: document.is_starred },
    });
  } catch (error) {
    next(error);
  }
};

export const getRecentDocuments = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const { limit = 20 } = req.query;

    const recent = await RecentDocument.findAll({
      where: { user_id: req.user.id },
      include: [
        {
          model: Document,
          as: 'Document',
          where: { team_id: teamId, is_deleted: false },
        },
      ],
      order: [['opened_at', 'DESC']],
      limit: Number(limit),
    });

    res.json({
      success: true,
      data: {
        documents: recent.map((r) => (r as any).Document),
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getDocumentVersions = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;
    const { page = 1, limit = 10 } = req.query;

    const offset = (Number(page) - 1) * Number(limit);

    const { count, rows } = await DocumentVersion.findAndCountAll({
      where: { document_id: documentId },
      order: [['version', 'DESC']],
      limit: Number(limit),
      offset,
    });

    res.json({
      success: true,
      data: {
        versions: rows,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total: count,
          totalPages: Math.ceil(count / Number(limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const restoreVersion = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId, documentId, versionId } = req.params;

    const version = await DocumentVersion.findOne({
      where: { id: versionId, document_id: documentId },
    });

    if (!version) {
      throw new AppError('Version not found', 404);
    }

    const document = await Document.findOne({
      where: { id: documentId, team_id: teamId },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const maxVersion = await DocumentVersion.max('version', {
      where: { document_id: documentId },
    });

    await DocumentVersion.create({
      document_id: documentId,
      version: (maxVersion as number) + 1,
      content: document.content,
      created_by: req.user.id,
    });

    await document.update({
      content: version.content,
      last_edited_by: req.user.id,
      last_edited_at: new Date(),
    });

    res.json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const moveDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;
    const { parent_id, new_position } = req.body;

    const document = await Document.findOne({
      where: { id: documentId, team_id: teamId, is_deleted: false },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const updateData: any = {
      last_edited_at: new Date(),
    };

    if (parent_id !== undefined) {
      updateData.parent_id = parent_id || null;
    }

    if (new_position !== undefined) {
      await Document.update(
        { position: sequelize.literal('position + 1') },
        {
          where: {
            team_id: teamId,
            parent_id: parent_id || null,
            is_deleted: false,
            position: { [Op.gte]: new_position },
          },
        }
      );
      updateData.position = new_position;
    }

    await document.update(updateData);

    const redis = await getRedisClient();
    await redis.del(`doc:tree:${teamId}`);

    res.json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const getTags = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId } = req.params;

    const tags = await Tag.findAll({
      where: { team_id: teamId },
      order: [['name', 'ASC']],
    });

    res.json({
      success: true,
      data: { tags },
    });
  } catch (error) {
    next(error);
  }
};

export const createTag = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const { name, color } = req.body;

    if (!name) {
      throw new AppError('Tag name is required', 400);
    }

    const tag = await Tag.create({
      team_id: teamId,
      name,
      color: color || '#3B82F6',
      created_by: req.user.id,
    });

    res.status(201).json({
      success: true,
      data: { tag },
    });
  } catch (error) {
    next(error);
  }
};

export const updateTag = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, tagId } = req.params;
    const { name, color } = req.body;

    const tag = await Tag.findOne({
      where: { id: tagId, team_id: teamId },
    });

    if (!tag) {
      throw new AppError('Tag not found', 404);
    }

    await tag.update({
      name: name || tag.name,
      color: color !== undefined ? color : tag.color,
    });

    res.json({
      success: true,
      data: { tag },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteTag = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, tagId } = req.params;

    const tag = await Tag.findOne({
      where: { id: tagId, team_id: teamId },
    });

    if (!tag) {
      throw new AppError('Tag not found', 404);
    }

    await tag.destroy();

    res.json({
      success: true,
      data: { message: 'Tag deleted' },
    });
  } catch (error) {
    next(error);
  }
};

export const addTagToDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId, tagId } = req.params;

    await DocumentTag.findOrCreate({
      where: { document_id: documentId, tag_id: tagId },
    });

    res.json({
      success: true,
      data: { message: 'Tag added' },
    });
  } catch (error) {
    next(error);
  }
};

export const removeTagFromDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId, tagId } = req.params;

    await DocumentTag.destroy({
      where: { document_id: documentId, tag_id: tagId },
    });

    res.json({
      success: true,
      data: { message: 'Tag removed' },
    });
  } catch (error) {
    next(error);
  }
};
