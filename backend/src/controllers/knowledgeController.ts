import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { KnowledgeArticle, KnowledgeCategory, User } from '../models';
import { knowledgeSearchService } from '../services/knowledgeSearchService';

export const searchArticles = async (req: AuthRequest, res: Response) => {
  try {
    const { q, categoryId, page = 1, pageSize = 20 } = req.query;

    let articles: KnowledgeArticle[];

    if (q && typeof q === 'string') {
      // 使用新的中文搜索服务
      articles = await knowledgeSearchService.search(q, Number(pageSize) * 2);

      // 按分类过滤
      if (categoryId) {
        articles = articles.filter((a) => a.categoryId === categoryId);
      }
    } else {
      // 无搜索词时返回所有已发布文章
      articles = await KnowledgeArticle.findAll({
        where: {
          status: 'published',
          ...(categoryId ? { categoryId } : {}),
        },
        order: [['updatedAt', 'DESC']],
        limit: Number(pageSize),
      });
    }

    // 手动分页
    const startIndex = (Number(page) - 1) * Number(pageSize);
    const paginatedArticles = articles.slice(startIndex, startIndex + Number(pageSize));

    // 加载关联数据
    const articlesWithRelations = await Promise.all(
      paginatedArticles.map(async (article) => {
        return KnowledgeArticle.findByPk(article.id, {
          include: [
            { model: KnowledgeCategory, as: 'category', attributes: ['id', 'name'] },
            { model: User, as: 'author', attributes: ['id', 'fullName'] },
          ],
        });
      })
    );

    res.json({
      code: 0,
      data: {
        articles: articlesWithRelations.filter(Boolean),
        total: articles.length,
        page: Number(page),
        pageSize: Number(pageSize),
      },
      message: 'success',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const getArticle = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;

    const article = await KnowledgeArticle.findByPk(id, {
      include: [
        { model: KnowledgeCategory, as: 'category', attributes: ['id', 'name'] },
        { model: User, as: 'author', attributes: ['id', 'fullName'] },
      ],
    });

    if (!article) {
      return res.status(404).json({
        code: 404,
        data: null,
        message: '文章不存在',
      });
    }

    article.viewCount += 1;
    await article.save();

    res.json({
      code: 0,
      data: article,
      message: 'success',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const createArticle = async (req: AuthRequest, res: Response) => {
  try {
    const article = await KnowledgeArticle.create({
      ...req.body,
      authorId: req.user!.id,
    });

    res.status(201).json({
      code: 0,
      data: article,
      message: '文章创建成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const updateArticle = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const article = await KnowledgeArticle.findByPk(id);

    if (!article) {
      return res.status(404).json({
        code: 404,
        data: null,
        message: '文章不存在',
      });
    }

    await article.update(req.body);

    res.json({
      code: 0,
      data: article,
      message: '文章更新成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const getCategories = async (_req: AuthRequest, res: Response) => {
  try {
    const categories = await KnowledgeCategory.findAll({
      include: [{ model: KnowledgeCategory, as: 'children' }],
      order: [['sortOrder', 'ASC']],
      where: { parentId: null },
    });

    res.json({
      code: 0,
      data: categories,
      message: 'success',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};

export const submitFeedback = async (req: AuthRequest, res: Response) => {
  try {
    const { id } = req.params;
    const { isHelpful } = req.body;

    const article = await KnowledgeArticle.findByPk(id);
    if (!article) {
      return res.status(404).json({
        code: 404,
        data: null,
        message: '文章不存在',
      });
    }

    if (isHelpful) {
      article.helpfulCount += 1;
    } else {
      article.notHelpfulCount += 1;
    }
    await article.save();

    res.json({
      code: 0,
      data: article,
      message: '反馈提交成功',
    });
  } catch (error: any) {
    res.status(400).json({
      code: 400,
      data: null,
      message: error.message,
    });
  }
};
