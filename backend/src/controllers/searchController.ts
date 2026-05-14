import { Response, NextFunction } from 'express';
import { QueryTypes } from 'sequelize';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import sequelize from '../config/database';
import { Document, Tag } from '../models';

type SearchScope = 'all' | 'created' | 'shared' | 'team';

export const searchDocuments = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const {
      q,
      scope = 'all',
      tags = [],
      page = 1,
      limit = 20,
    } = req.query;

    if (!q || typeof q !== 'string' || q.trim().length === 0) {
      return res.json({
        success: true,
        data: {
          documents: [],
          pagination: {
            page: 1,
            limit: Number(limit),
            total: 0,
            totalPages: 0,
          },
        },
      });
    }

    const offset = (Number(page) - 1) * Number(limit);
    const searchQuery = q.trim();

    let whereConditions: string[] = [
      'd.team_id = $teamId',
      'd.is_deleted = false',
    ];

    const replacements: any = {
      teamId,
      searchQuery,
      userId: req.user.id,
      offset,
      limit: Number(limit),
    };

    switch (scope as SearchScope) {
      case 'created':
        whereConditions.push('d.created_by = $userId');
        break;
      case 'shared':
        whereConditions.push(
          'EXISTS (SELECT 1 FROM document_permissions dp WHERE dp.document_id = d.id AND dp.user_id = $userId)'
        );
        break;
      case 'team':
        whereConditions.push(
          `EXISTS (SELECT 1 FROM team_members tm WHERE tm.team_id = $teamId AND tm.user_id = $userId)`
        );
        break;
    }

    const tagIds = Array.isArray(tags) ? tags : [tags].filter(Boolean);
    if (tagIds.length > 0) {
      whereConditions.push(
        `EXISTS (
          SELECT 1 FROM document_tags dt 
          WHERE dt.document_id = d.id 
          AND dt.tag_id IN (${tagIds.map((_, i) => `$tagId${i}`).join(',')})
        )`
      );
      tagIds.forEach((tagId, i) => {
        replacements[`tagId${i}`] = tagId;
      });
    }

    const countQuery = `
      SELECT COUNT(*) as total
      FROM documents d
      WHERE ${whereConditions.join(' AND ')}
      AND d.search_vector @@ plainto_tsquery('chinese', $searchQuery)
    `;

    const searchQuerySql = `
      SELECT 
        d.id,
        d.title,
        d.parent_id,
        d.created_by,
        d.last_edited_by,
        d.last_edited_at,
        d.created_at,
        ts_rank(d.search_vector, plainto_tsquery('chinese', $searchQuery)) as rank,
        ts_headline('chinese', d.title, plainto_tsquery('chinese', $searchQuery), 
          'StartSel=<mark>, StopSel=</mark>, MaxWords=50, MinWords=15, ShortWord=3') as title_highlight
      FROM documents d
      WHERE ${whereConditions.join(' AND ')}
      AND d.search_vector @@ plainto_tsquery('chinese', $searchQuery)
      ORDER BY rank DESC, d.last_edited_at DESC
      LIMIT $limit OFFSET $offset
    `;

    const countResult = await sequelize.query(countQuery, {
      type: QueryTypes.SELECT,
      replacements,
    });

    const documents = await sequelize.query(searchQuerySql, {
      type: QueryTypes.SELECT,
      replacements,
    });

    const total = parseInt((countResult[0] as any).total, 10);

    const docIds = (documents as any[]).map((d) => d.id);
    const tagsForDocs = await sequelize.query(
      `
      SELECT dt.document_id, t.id, t.name, t.color
      FROM document_tags dt
      JOIN tags t ON dt.tag_id = t.id
      WHERE dt.document_id IN (${docIds.map((_, i) => `$doc${i}`).join(',')})
      `,
      {
        type: QueryTypes.SELECT,
        replacements: docIds.reduce((acc, id, i) => ({ ...acc, [`doc${i}`]: id }), {}),
      }
    );

    const tagMap = new Map<string, any[]>();
    (tagsForDocs as any[]).forEach((row: any) => {
      if (!tagMap.has(row.document_id)) {
        tagMap.set(row.document_id, []);
      }
      tagMap.get(row.document_id)!.push({
        id: row.id,
        name: row.name,
        color: row.color,
      });
    });

    const results = (documents as any[]).map((doc: any) => ({
      ...doc,
      tags: tagMap.get(doc.id) || [],
    }));

    res.json({
      success: true,
      data: {
        documents: results,
        pagination: {
          page: Number(page),
          limit: Number(limit),
          total,
          totalPages: Math.ceil(total / Number(limit)),
        },
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getSearchSuggestions = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const { q } = req.query;

    if (!q || typeof q !== 'string' || q.trim().length < 2) {
      return res.json({
        success: true,
        data: { suggestions: [] },
      });
    }

    const searchQuery = q.trim();

    const suggestions = await Document.findAll({
      where: {
        team_id: teamId,
        is_deleted: false,
        title: {
          [sequelize.Op.iLike]: `%${searchQuery}%`,
        },
      },
      attributes: ['id', 'title'],
      limit: 10,
      order: [['last_edited_at', 'DESC']],
    });

    res.json({
      success: true,
      data: {
        suggestions: suggestions.map((s) => ({
          id: s.id,
          title: s.title,
        })),
      },
    });
  } catch (error) {
    next(error);
  }
};
