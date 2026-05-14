import { Request, Response } from 'express';
import { DocumentTemplate, Document, TeamMember, Tag } from '../models';
import { Op } from 'sequelize';
import { v4 as uuidv4 } from 'uuid';

const BUILT_IN_TEMPLATES = [
  {
    id: 'built-in-meeting-notes',
    name: '会议纪要',
    description: '记录会议时间、地点、参会人员和决议事项',
    category: '团队协作',
    content: [
      { type: 'heading1', text: '会议纪要' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '基本信息' },
      { type: 'paragraph', text: '会议时间：___________' },
      { type: 'paragraph', text: '会议地点：___________' },
      { type: 'paragraph', text: '主持人：___________' },
      { type: 'paragraph', text: '参会人员：___________' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '会议议题' },
      { type: 'bulleted-list', items: ['议题一', '议题二', '议题三'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '讨论内容' },
      { type: 'quote', text: '请在此记录详细讨论内容...' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '决议事项' },
      { type: 'table', rows: [['序号', '事项', '负责人', '截止日期'], ['1', '', '', ''], ['2', '', '', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '下次会议安排' },
      { type: 'paragraph', text: '时间：___________' },
      { type: 'paragraph', text: '议题：___________' }
    ]
  },
  {
    id: 'built-in-project-plan',
    name: '项目计划',
    description: '制定项目目标、里程碑和任务分解',
    category: '项目管理',
    content: [
      { type: 'heading1', text: '项目计划' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '项目概述' },
      { type: 'table', rows: [['项目名称', ''], ['项目编号', ''], ['负责人', ''], ['项目周期', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '项目目标' },
      { type: 'quote', text: '请简要描述项目目标和预期成果...' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '里程碑' },
      { type: 'table', rows: [['阶段', '任务', '开始时间', '结束时间', '负责人'], ['第一阶段', '', '', '', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '风险评估' },
      { type: 'table', rows: [['风险项', '概率', '影响', '应对措施'], ['', '', '', '']] }
    ]
  },
  {
    id: 'built-in-weekly-report',
    name: '周报',
    description: '本周工作总结和下周计划',
    category: '个人工作',
    content: [
      { type: 'heading1', text: '工作周报' },
      { type: 'paragraph', text: '' },
      { type: 'table', rows: [['报告人', ''], ['所属团队', ''], ['报告周期', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '本周完成工作' },
      { type: 'checkbox', items: [{ text: '完成任务一', checked: false }, { text: '完成任务二', checked: false }] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '遇到的问题' },
      { type: 'bulleted-list', items: ['问题一', '问题二'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '下周计划' },
      { type: 'checkbox', items: [{ text: '计划任务一', checked: false }, { text: '计划任务二', checked: false }] }
    ]
  },
  {
    id: 'built-in-tech-spec',
    name: '技术方案',
    description: '详细的技术架构设计文档',
    category: '技术文档',
    content: [
      { type: 'heading1', text: '技术方案文档' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '1. 需求背景' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '2. 技术选型' },
      { type: 'code', language: 'javascript', text: '// 示例代码\nfunction example() {\n  return "技术方案";\n}' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '3. 系统架构' },
      { type: 'diagram', chartType: 'flowchart', code: 'graph TD\n    A[用户] --> B[前端]\n    B --> C[后端]\n    C --> D[数据库]' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '4. 模块设计' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '5. 部署方案' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '6. 风险评估' }
    ]
  },
  {
    id: 'built-in-prd',
    name: '需求文档',
    description: '产品需求规格说明书',
    category: '产品文档',
    content: [
      { type: 'heading1', text: '产品需求文档 (PRD)' },
      { type: 'paragraph', text: '' },
      { type: 'table', rows: [['版本号', ''], ['撰写人', ''], ['撰写日期', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '1. 背景介绍' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '2. 目标用户' },
      { type: 'bulleted-list', items: ['用户类型一', '用户类型二'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '3. 功能需求' },
      { type: 'table', rows: [['功能ID', '功能描述', '优先级', '备注'], ['F001', '', 'P0', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '4. 非功能需求' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '5. 数据统计' }
    ]
  },
  {
    id: 'built-in-retrospective',
    name: '复盘报告',
    description: '项目结束后的总结回顾',
    category: '项目管理',
    content: [
      { type: 'heading1', text: '项目复盘报告' },
      { type: 'paragraph', text: '' },
      { type: 'table', rows: [['项目名称', ''], ['复盘日期', ''], ['参与人员', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '1. 项目概况' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '2. 做得好的地方' },
      { type: 'bulleted-list', items: ['亮点一', '亮点二'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '3. 可以改进的地方' },
      { type: 'bulleted-list', items: ['问题一', '问题二'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '4. 经验教训' },
      { type: 'quote', text: '在此记录从本次项目中学到的经验...' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '5. 下一步行动计划' }
    ]
  },
  {
    id: 'built-in-okr',
    name: 'OKR对齐',
    description: '目标与关键成果管理',
    category: '绩效管理',
    content: [
      { type: 'heading1', text: 'OKR 目标与关键成果' },
      { type: 'paragraph', text: '' },
      { type: 'table', rows: [['周期', ''], ['团队', ''], ['负责人', '']] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '目标 1: [目标名称]' },
      { type: 'heading3', text: 'KR1: [关键结果一]' },
      { type: 'paragraph', text: '当前进度：___%' },
      { type: 'heading3', text: 'KR2: [关键结果二]' },
      { type: 'paragraph', text: '当前进度：___%' },
      { type: 'heading3', text: 'KR3: [关键结果三]' },
      { type: 'paragraph', text: '当前进度：___%' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '目标 2: [目标名称]' },
      { type: 'heading3', text: 'KR1: [关键结果一]' }
    ]
  },
  {
    id: 'built-in-knowledge-home',
    name: '知识库首页',
    description: '团队知识库的入口导航页',
    category: '团队协作',
    content: [
      { type: 'heading1', text: '团队知识库' },
      { type: 'paragraph', text: '欢迎使用团队知识管理平台！' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '📚 文档分类' },
      { type: 'bulleted-list', items: ['产品文档', '技术文档', '运营资料', '培训材料'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '🔗 快速链接' },
      { type: 'bulleted-list', items: ['团队规章制度', '新人入职指南', '常用工具集合', 'FAQ 常见问题'] },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '📅 最近更新' },
      { type: 'paragraph', text: '2024年 - 更新记录' },
      { type: 'paragraph', text: '' },
      { type: 'heading2', text: '👥 知识贡献者' },
      { type: 'paragraph', text: '感谢以下同事的贡献：' }
    ]
  }
];

export class TemplateController {
  async initBuiltInTemplates(): Promise<void> {
    for (const template of BUILT_IN_TEMPLATES) {
      const existing = await DocumentTemplate.findOne({
        where: { templateType: 'public', name: template.name }
      });

      if (!existing) {
        await DocumentTemplate.create({
          id: template.id,
          templateType: 'public',
          name: template.name,
          description: template.description,
          category: template.category,
          content: template.content,
          createdBy: uuidv4().replace(/-/g, '0').slice(0, 8) + '-0000-4000-8000-000000000000'
        });
      }
    }
  }

  async saveAsTemplate(req: Request, res: Response): Promise<void> {
    const { documentId } = req.params;
    const { name, description, category, thumbnailUrl } = req.body;
    const userId = (req as any).userId;

    try {
      const document = await Document.findOne({
        where: { id: documentId, is_deleted: false }
      });

      if (!document) {
        res.status(404).json({ success: false, error: '文档不存在' });
        return;
      }

      const template = await DocumentTemplate.create({
        templateType: 'team',
        teamId: document.teamId,
        name,
        description,
        category,
        content: document.content,
        thumbnailUrl,
        sourceDocumentId: documentId,
        createdBy: userId
      });

      res.json({ success: true, data: template });
    } catch (error) {
      console.error('保存模板失败:', error);
      res.status(500).json({ success: false, error: '保存模板失败' });
    }
  }

  async getTemplates(req: Request, res: Response): Promise<void> {
    const { teamId } = req.query;
    const { category, search, templateType } = req.query;

    try {
      const where: any = {};

      if (templateType) {
        where.templateType = templateType;
      } else {
        where[Op.or] = [
          { templateType: 'public' },
          { templateType: 'team', teamId }
        ];
      }

      if (category) {
        where.category = category;
      }

      if (search) {
        where[Op.or] = [
          { name: { [Op.iLike]: `%${search}%` } },
          { description: { [Op.iLike]: `%${search}%` } }
        ];
      }

      const templates = await DocumentTemplate.findAll({
        where,
        include: [{ association: 'creator', attributes: ['id', 'name', 'avatarUrl'] }],
        order: [['createdAt', 'DESC']]
      });

      const categories = await DocumentTemplate.findAll({
        attributes: ['category'],
        where: where,
        group: ['category']
      });

      res.json({
        success: true,
        data: {
          templates,
          categories: categories.map(c => c.category).filter(Boolean)
        }
      });
    } catch (error) {
      console.error('获取模板列表失败:', error);
      res.status(500).json({ success: false, error: '获取模板列表失败' });
    }
  }

  async createDocumentFromTemplate(req: Request, res: Response): Promise<void> {
    const { templateId } = req.params;
    const { teamId, parentId, title } = req.body;
    const userId = (req as any).userId;

    try {
      const template = await DocumentTemplate.findByPk(templateId);

      if (!template) {
        res.status(404).json({ success: false, error: '模板不存在' });
        return;
      }

      const docTitle = title || template.name + ' (副本)';

      const maxPosition = await Document.max('position', {
        where: { teamId, parentId, is_deleted: false }
      });

      const document = await Document.create({
        teamId,
        parentId,
        title: docTitle,
        content: template.content,
        position: (maxPosition || 0) + 1,
        createdBy: userId,
        lastEditedBy: userId,
        lastEditedAt: new Date()
      });

      const { TemplateUsage } = await import('../models');
      if (TemplateUsage) {
        await (TemplateUsage as any).create({
          templateId,
          documentId: document.id,
          createdBy: userId
        });
      }

      res.json({ success: true, data: document });
    } catch (error) {
      console.error('从模板创建文档失败:', error);
      res.status(500).json({ success: false, error: '从模板创建文档失败' });
    }
  }

  async deleteTemplate(req: Request, res: Response): Promise<void> {
    const { templateId } = req.params;
    const userId = (req as any).userId;

    try {
      const template = await DocumentTemplate.findByPk(templateId);

      if (!template) {
        res.status(404).json({ success: false, error: '模板不存在' });
        return;
      }

      if (template.templateType === 'public') {
        res.status(403).json({ success: false, error: '无法删除公开模板' });
        return;
      }

      const teamMember = await TeamMember.findOne({
        where: { teamId: template.teamId, userId }
      });

      if (!teamMember) {
        res.status(403).json({ success: false, error: '无权删除此模板' });
        return;
      }

      if (template.createdBy !== userId && teamMember.role !== 'admin') {
        res.status(403).json({ success: false, error: '无权删除此模板' });
        return;
      }

      await template.destroy();

      res.json({ success: true });
    } catch (error) {
      console.error('删除模板失败:', error);
      res.status(500).json({ success: false, error: '删除模板失败' });
    }
  }
}

export const templateController = new TemplateController();
