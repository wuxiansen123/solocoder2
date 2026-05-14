import { Response, NextFunction } from 'express';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import {
  Document,
  DocumentPermission,
  DocumentShare,
  TeamMember,
  User,
} from '../models';
import { hashPassword, comparePassword } from '../services/jwtService';
import { v4 as uuidv4 } from 'uuid';

const getDocumentHierarchy = async (documentId: string): Promise<string[]> => {
  const docIds: string[] = [];
  let currentId: string | null = documentId;

  while (currentId) {
    docIds.unshift(currentId);
    const doc = await Document.findOne({
      where: { id: currentId },
      attributes: ['parent_id'],
    });
    currentId = doc?.parent_id || null;
  }

  return docIds;
};

const getChildDocumentIds = async (documentId: string): Promise<string[]> => {
  const docIds: string[] = [documentId];
  const queue = [documentId];

  while (queue.length > 0) {
    const parentId = queue.shift()!;
    const children = await Document.findAll({
      where: { parent_id: parentId, is_deleted: false },
      attributes: ['id'],
    });
    for (const child of children) {
      docIds.push(child.id);
      queue.push(child.id);
    }
  }

  return docIds;
};

const getEffectivePermission = async (
  documentId: string,
  userId: string
): Promise<string | null> => {
  const hierarchy = await getDocumentHierarchy(documentId);

  for (const docId of hierarchy.reverse()) {
    const perm = await DocumentPermission.findOne({
      where: { document_id: docId, user_id: userId },
    });
    if (perm && !perm.is_inherited) {
      return perm.permission_type;
    }
  }

  return null;
};

export const setDocumentPermission = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;
    const { user_id, team_id, permission_type } = req.body;

    if (!permission_type || !['view', 'edit', 'comment', 'manage'].includes(permission_type)) {
      throw new AppError('Invalid permission type', 400);
    }

    if (!user_id && !team_id) {
      throw new AppError('Either user_id or team_id is required', 400);
    }

    const document = await Document.findOne({
      where: { id: documentId, team_id: teamId, is_deleted: false },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const [permission] = await DocumentPermission.findOrCreate({
      where: {
        document_id: documentId,
        ...(user_id ? { user_id } : { team_id }),
      },
      defaults: {
        document_id: documentId,
        user_id: user_id || null,
        team_id: team_id || null,
        permission_type,
        is_inherited: false,
      },
    });

    if (permission.permission_type !== permission_type) {
      await permission.update({ permission_type });
    }

    res.json({
      success: true,
      data: { permission },
    });
  } catch (error) {
    next(error);
  }
};

export const setChildDocumentsPermission = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;
    const { user_id, team_id, permission_type, recursive = true } = req.body;

    const document = await Document.findOne({
      where: { id: documentId, team_id: teamId, is_deleted: false },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    let childIds: string[] = [];
    if (recursive) {
      const allIds = await getChildDocumentIds(documentId);
      childIds = allIds.filter((id) => id !== documentId);
    } else {
      const children = await Document.findAll({
        where: { parent_id: documentId, is_deleted: false },
        attributes: ['id'],
      });
      childIds = children.map((c) => c.id);
    }

    for (const docId of childIds) {
      await DocumentPermission.upsert({
        document_id: docId,
        user_id: user_id || null,
        team_id: team_id || null,
        permission_type,
        is_inherited: true,
      });
    }

    res.json({
      success: true,
      data: {
        message: `Permissions set for ${childIds.length} documents`,
        updated_count: childIds.length,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getDocumentPermissions = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;

    const userPermissions = await DocumentPermission.findAll({
      where: { document_id: documentId, user_id: { [Symbol('ne')]: null } },
      include: [
        {
          model: User,
          as: 'User',
          attributes: ['id', 'email', 'name', 'avatar_url'],
        },
      ],
    });

    const teamPermissions = await DocumentPermission.findAll({
      where: { document_id: documentId, team_id: { [Symbol('ne')]: null } },
    });

    res.json({
      success: true,
      data: {
        user_permissions: userPermissions.map((p) => ({
          ...p.toJSON(),
          user: (p as any).User,
        })),
        team_permissions: teamPermissions,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const removeDocumentPermission = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId, permissionId } = req.params;

    await DocumentPermission.destroy({
      where: { id: permissionId, document_id: documentId },
    });

    res.json({
      success: true,
      data: { message: 'Permission removed' },
    });
  } catch (error) {
    next(error);
  }
};

export const checkDocumentAccess = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      return res.json({
        success: true,
        data: { has_access: false, permission: null },
      });
    }

    const { teamId, documentId } = req.params;

    const membership = await TeamMember.findOne({
      where: { team_id: teamId, user_id: req.user.id },
    });

    if (membership && (membership.role === 'admin' || membership.role === 'editor')) {
      return res.json({
        success: true,
        data: { has_access: true, permission: 'edit' },
      });
    }

    const permission = await getEffectivePermission(documentId, req.user.id);

    res.json({
      success: true,
      data: {
        has_access: permission !== null,
        permission,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const createShareLink = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId, documentId } = req.params;
    const { access_level = 'view', password, expires_in } = req.body;

    const document = await Document.findOne({
      where: { id: documentId, team_id: teamId, is_deleted: false },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const shareToken = uuidv4().replace(/-/g, '');
    const now = new Date();

    let expiresAt: Date | null = null;
    if (expires_in) {
      const durationMap: Record<string, number> = {
        '1d': 24 * 60 * 60 * 1000,
        '7d': 7 * 24 * 60 * 60 * 1000,
        '30d': 30 * 24 * 60 * 60 * 1000,
      };
      expiresAt = new Date(now.getTime() + (durationMap[expires_in] || 7 * 24 * 60 * 60 * 1000));
    }

    const share = await DocumentShare.create({
      document_id: documentId,
      share_token: shareToken,
      access_level,
      password_hash: password ? await hashPassword(password) : null,
      expires_at: expiresAt,
      is_active: true,
      created_by: req.user.id,
    });

    res.status(201).json({
      success: true,
      data: {
        share: {
          ...share.toJSON(),
          share_url: `${process.env.CLIENT_URL || 'http://localhost:5173'}/share/${shareToken}`,
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getShareLinks = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId } = req.params;

    const shares = await DocumentShare.findAll({
      where: { document_id: documentId, is_active: true },
      order: [['created_at', 'DESC']],
    });

    res.json({
      success: true,
      data: { shares },
    });
  } catch (error) {
    next(error);
  }
};

export const updateShareLink = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId, shareId } = req.params;
    const { access_level, is_active, password } = req.body;

    const share = await DocumentShare.findOne({
      where: { id: shareId, document_id: documentId },
    });

    if (!share) {
      throw new AppError('Share link not found', 404);
    }

    const updateData: any = {};
    if (access_level) updateData.access_level = access_level;
    if (is_active !== undefined) updateData.is_active = is_active;
    if (password !== undefined) {
      updateData.password_hash = password ? await hashPassword(password) : null;
    }

    await share.update(updateData);

    res.json({
      success: true,
      data: { share },
    });
  } catch (error) {
    next(error);
  }
};

export const deleteShareLink = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { teamId, documentId, shareId } = req.params;

    await DocumentShare.destroy({
      where: { id: shareId, document_id: documentId },
    });

    res.json({
      success: true,
      data: { message: 'Share link deleted' },
    });
  } catch (error) {
    next(error);
  }
};

export const accessSharedDocument = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const { shareToken } = req.params;
    const { password } = req.body;

    const share = await DocumentShare.findOne({
      where: { share_token: shareToken, is_active: true },
      include: [
        {
          model: Document,
          as: 'Document',
          where: { is_deleted: false },
          include: [
            {
              model: Tag,
              through: { attributes: [] },
            },
          ],
        },
      ],
    });

    if (!share) {
      throw new AppError('Share link not found or expired', 404);
    }

    if (share.expires_at && share.expires_at < new Date()) {
      throw new AppError('Share link has expired', 400);
    }

    if (share.password_hash) {
      if (!password) {
        return res.status(401).json({
          success: false,
          error: 'Password required',
          requires_password: true,
        });
      }

      const isValid = await comparePassword(password, share.password_hash);
      if (!isValid) {
        throw new AppError('Invalid password', 401);
      }
    }

    await share.update({ views_count: share.views_count + 1 });

    res.json({
      success: true,
      data: {
        document: (share as any).Document,
        access_level: share.access_level,
      },
    });
  } catch (error) {
    next(error);
  }
};
