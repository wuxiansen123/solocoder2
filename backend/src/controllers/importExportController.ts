import { Response, NextFunction } from 'express';
import fs from 'fs';
import path from 'path';
import archiver from 'archiver';
import puppeteer from 'puppeteer';
import { marked } from 'marked';
import { v4 as uuidv4 } from 'uuid';
import { AuthRequest } from '../middleware/auth';
import { AppError } from '../middleware/errorHandler';
import { Document, ExportTask, File, Tag } from '../models';
import config from '../config';
import logger from '../utils/logger';

const blockToMarkdown = (block: any): string => {
  switch (block.type) {
    case 'heading1':
      return `# ${block.text || ''}\n\n`;
    case 'heading2':
      return `## ${block.text || ''}\n\n`;
    case 'heading3':
      return `### ${block.text || ''}\n\n`;
    case 'paragraph':
      return `${block.text || ''}\n\n`;
    case 'bulletList':
      return (block.items || []).map((item: string) => `- ${item}`).join('\n') + '\n\n';
    case 'orderedList':
      return (block.items || [])
        .map((item: string, i: number) => `${i + 1}. ${item}`)
        .join('\n') + '\n\n';
    case 'todoList':
      return (block.items || [])
        .map((item: any) => `- [${item.checked ? 'x' : ' '}] ${item.text}`)
        .join('\n') + '\n\n';
    case 'code':
      return `\`\`\`${block.language || ''}\n${block.text || ''}\n\`\`\`\n\n`;
    case 'quote':
      return `> ${block.text || ''}\n\n`;
    case 'divider':
      return `---\n\n`;
    case 'image':
      return `![${block.alt || ''}](${block.url || ''})\n\n`;
    case 'table':
      if (!block.rows || block.rows.length === 0) return '';
      const headers = block.rows[0].map((cell: string) => cell || '').join(' | ');
      const separator = block.rows[0].map(() => '---').join(' | ');
      const body = block.rows
        .slice(1)
        .map((row: string[]) => row.map((cell) => cell || '').join(' | '))
        .join('\n');
      return `| ${headers} |\n| ${separator} |\n${body ? '| ' + body + ' |\n\n' : '\n'}`;
    default:
      return `${block.text || ''}\n\n`;
  }
};

const documentToMarkdown = (doc: Document, includeTitle = true): string => {
  let md = '';
  if (includeTitle) {
    md = `# ${doc.title}\n\n`;
  }
  const content = Array.isArray(doc.content) ? doc.content : [];
  md += content.map(blockToMarkdown).join('');
  return md;
};

const markdownToBlocks = (markdown: string): any[] => {
  const blocks: any[] = [];
  const lines = markdown.split('\n');
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    if (line.startsWith('# ')) {
      blocks.push({ id: uuidv4(), type: 'heading1', text: line.slice(2).trim() });
      i++;
    } else if (line.startsWith('## ')) {
      blocks.push({ id: uuidv4(), type: 'heading2', text: line.slice(3).trim() });
      i++;
    } else if (line.startsWith('### ')) {
      blocks.push({ id: uuidv4(), type: 'heading3', text: line.slice(4).trim() });
      i++;
    } else if (line.startsWith('```')) {
      const language = line.slice(3).trim();
      const codeLines: string[] = [];
      i++;
      while (i < lines.length && !lines[i].startsWith('```')) {
        codeLines.push(lines[i]);
        i++;
      }
      i++;
      blocks.push({
        id: uuidv4(),
        type: 'code',
        text: codeLines.join('\n'),
        language: language || 'text',
      });
    } else if (line.startsWith('> ')) {
      const quoteLines: string[] = [line.slice(2)];
      i++;
      while (i < lines.length && lines[i].startsWith('> ')) {
        quoteLines.push(lines[i].slice(2));
        i++;
      }
      blocks.push({ id: uuidv4(), type: 'quote', text: quoteLines.join('\n') });
    } else if (line.startsWith('---') || line.startsWith('***')) {
      blocks.push({ id: uuidv4(), type: 'divider' });
      i++;
    } else if (line.startsWith('![') && line.includes('](')) {
      const match = line.match(/!\[([^\]]*)\]\(([^)]+)\)/);
      if (match) {
        blocks.push({
          id: uuidv4(),
          type: 'image',
          alt: match[1],
          url: match[2],
        });
      }
      i++;
    } else if (line.startsWith('- [ ] ') || line.startsWith('- [x] ') || line.startsWith('- [X] ')) {
      const items: any[] = [];
      while (i < lines.length && (lines[i].startsWith('- [ ] ') || lines[i].startsWith('- [x] ') || lines[i].startsWith('- [X] '))) {
        const checked = lines[i].startsWith('- [x] ') || lines[i].startsWith('- [X] ');
        const text = lines[i].slice(6).trim();
        items.push({ text, checked });
        i++;
      }
      blocks.push({ id: uuidv4(), type: 'todoList', items });
    } else if (line.startsWith('- ') || line.startsWith('* ')) {
      const items: string[] = [];
      while (i < lines.length && (lines[i].startsWith('- ') || lines[i].startsWith('* '))) {
        items.push(lines[i].slice(2).trim());
        i++;
      }
      blocks.push({ id: uuidv4(), type: 'bulletList', items });
    } else if (/^\d+\.\s/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s/.test(lines[i])) {
        const match = lines[i].match(/^\d+\.\s(.*)/);
        if (match) items.push(match[1].trim());
        i++;
      }
      blocks.push({ id: uuidv4(), type: 'orderedList', items });
    } else if (line.trim() === '') {
      i++;
    } else {
      const paraLines: string[] = [line];
      i++;
      while (i < lines.length && lines[i].trim() !== '') {
        paraLines.push(lines[i]);
        i++;
      }
      blocks.push({ id: uuidv4(), type: 'paragraph', text: paraLines.join(' ') });
    }
  }

  return blocks;
};

export const importMarkdown = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;
    const { parent_id, title } = req.body;

    if (!req.file) {
      throw new AppError('No file uploaded', 400);
    }

    const markdown = fs.readFileSync(req.file.path, 'utf-8');
    const blocks = markdownToBlocks(markdown);

    const docTitle = title || req.file.originalname.replace(/\.md$/, '') || '导入的文档';

    const document = await Document.create({
      team_id: teamId,
      parent_id: parent_id || null,
      title: docTitle,
      content: blocks,
      created_by: req.user.id,
      last_edited_by: req.user.id,
      last_edited_at: new Date(),
    });

    fs.unlinkSync(req.file.path);

    res.status(201).json({
      success: true,
      data: { document },
    });
  } catch (error) {
    next(error);
  }
};

export const exportMarkdown = async (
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
      where: { id: documentId, team_id: teamId, is_deleted: false },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const markdown = documentToMarkdown(document);
    const filename = `${document.title.replace(/[^a-zA-Z0-9\u4e00-\u9fa5]/g, '_')}.md`;

    res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${encodeURIComponent(filename)}"`);
    res.send(markdown);
  } catch (error) {
    next(error);
  }
};

export const exportPDF = async (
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
      where: { id: documentId, team_id: teamId, is_deleted: false },
    });

    if (!document) {
      throw new AppError('Document not found', 404);
    }

    const exportTask = await ExportTask.create({
      user_id: req.user.id,
      team_id: teamId,
      document_id: documentId,
      export_type: 'pdf',
      status: 'processing',
      expires_at: new Date(Date.now() + 30 * 60 * 1000),
    });

    process.nextTick(async () => {
      try {
        const markdown = documentToMarkdown(document);
        const htmlContent = await marked(markdown);

        const fullHtml = `
          <!DOCTYPE html>
          <html lang="zh-CN">
          <head>
            <meta charset="UTF-8">
            <title>${document.title}</title>
            <style>
              body {
                font-family: 'Noto Sans CJK SC', 'PingFang SC', 'Microsoft YaHei', sans-serif;
                padding: 40px;
                line-height: 1.6;
              }
              h1 { font-size: 28px; margin-bottom: 20px; }
              h2 { font-size: 24px; margin-top: 30px; margin-bottom: 15px; }
              h3 { font-size: 20px; margin-top: 25px; margin-bottom: 12px; }
              p { margin-bottom: 15px; }
              pre { background: #f6f8fa; padding: 16px; border-radius: 6px; overflow-x: auto; }
              code { font-family: 'Courier New', monospace; background: #f6f8fa; padding: 2px 4px; border-radius: 3px; }
              blockquote { border-left: 4px solid #dfe2e5; margin: 0; padding-left: 16px; color: #6a737d; }
              table { border-collapse: collapse; width: 100%; margin-bottom: 20px; }
              th, td { border: 1px solid #dfe2e5; padding: 8px 12px; text-align: left; }
              th { background: #f6f8fa; }
              ul, ol { margin-bottom: 15px; padding-left: 25px; }
              img { max-width: 100%; height: auto; }
              hr { border: none; border-top: 1px solid #dfe2e5; margin: 30px 0; }
            </style>
          </head>
          <body>
            ${htmlContent}
          </body>
          </html>
        `;

        const uploadDir = path.join(config.fileStorage.uploadDir, 'exports');
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true });
        }

        const filePath = path.join(uploadDir, `${exportTask.id}.pdf`);

        const browser = await puppeteer.launch({
          headless: true,
          args: ['--no-sandbox', '--disable-setuid-sandbox'],
          executablePath: config.puppeteer.executablePath || undefined,
        });

        const page = await browser.newPage();
        await page.setContent(fullHtml, { waitUntil: 'networkidle0' });
        await page.pdf({
          path: filePath,
          format: 'A4',
          printBackground: true,
          margin: { top: '20mm', right: '20mm', bottom: '20mm', left: '20mm' },
        });

        await browser.close();

        await exportTask.update({
          status: 'completed',
          file_path: filePath,
        });
      } catch (error) {
        logger.error('PDF export failed:', error);
        await exportTask.update({
          status: 'failed',
          error_message: (error as Error).message,
        });
      }
    });

    res.json({
      success: true,
      data: {
        task_id: exportTask.id,
        message: 'PDF export started',
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getExportStatus = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { taskId } = req.params;

    const task = await ExportTask.findOne({
      where: { id: taskId, user_id: req.user.id },
    });

    if (!task) {
      throw new AppError('Export task not found', 404);
    }

    res.json({
      success: true,
      data: { task },
    });
  } catch (error) {
    next(error);
  }
};

export const downloadExport = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { taskId } = req.params;

    const task = await ExportTask.findOne({
      where: { id: taskId, user_id: req.user.id, status: 'completed' },
    });

    if (!task || !task.file_path) {
      throw new AppError('Export task not found or not completed', 404);
    }

    if (task.expires_at < new Date()) {
      throw new AppError('Export file has expired', 400);
    }

    const ext = task.export_type === 'pdf' ? 'pdf' : task.export_type === 'zip' ? 'zip' : 'md';
    const contentType =
      task.export_type === 'pdf'
        ? 'application/pdf'
        : task.export_type === 'zip'
        ? 'application/zip'
        : 'text/markdown';

    res.setHeader('Content-Type', contentType);
    res.setHeader('Content-Disposition', `attachment; filename="export.${ext}"`);

    const fileStream = fs.createReadStream(task.file_path);
    fileStream.pipe(res);
  } catch (error) {
    next(error);
  }
};

export const exportKnowledgeBase = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    if (!req.user) {
      throw new AppError('Not authenticated', 401);
    }

    const { teamId } = req.params;

    const documents = await Document.findAll({
      where: { team_id: teamId, is_deleted: false },
      order: [['parent_id', 'ASC'], ['position', 'ASC']],
    });

    const exportTask = await ExportTask.create({
      user_id: req.user.id,
      team_id: teamId,
      export_type: 'zip',
      status: 'processing',
      expires_at: new Date(Date.now() + 30 * 60 * 1000),
    });

    process.nextTick(async () => {
      try {
        const uploadDir = path.join(config.fileStorage.uploadDir, 'exports');
        if (!fs.existsSync(uploadDir)) {
          fs.mkdirSync(uploadDir, { recursive: true });
        }

        const filePath = path.join(uploadDir, `${exportTask.id}.zip`);
        const output = fs.createWriteStream(filePath);
        const archive = archiver('zip', { zlib: { level: 9 } });

        archive.pipe(output);

        const docMap = new Map<string, Document>();
        documents.forEach((doc) => docMap.set(doc.id, doc));

        const getPath = (doc: Document, visited: Set<string> = new Set()): string => {
          if (visited.has(doc.id)) return doc.title.replace(/[\\/:*?"<>|]/g, '_');
          visited.add(doc.id);

          if (!doc.parent_id) {
            return doc.title.replace(/[\\/:*?"<>|]/g, '_');
          }

          const parent = docMap.get(doc.parent_id);
          if (!parent) {
            return doc.title.replace(/[\\/:*?"<>|]/g, '_');
          }

          const parentPath = getPath(parent, visited);
          return `${parentPath}/${doc.title.replace(/[\\/:*?"<>|]/g, '_')}`;
        };

        for (const doc of documents) {
          const docPath = getPath(doc) + '.md';
          const markdown = documentToMarkdown(doc, false);
          archive.append(markdown, { name: docPath });
        }

        const files = await File.findAll({ where: { team_id: teamId } });
        for (const file of files) {
          if (fs.existsSync(file.file_path)) {
            archive.file(file.file_path, { name: `attachments/${file.file_name}` });
          }
        }

        await archive.finalize();

        await new Promise((resolve, reject) => {
          output.on('close', resolve);
          output.on('error', reject);
        });

        await exportTask.update({
          status: 'completed',
          file_path: filePath,
        });
      } catch (error) {
        logger.error('Knowledge base export failed:', error);
        await exportTask.update({
          status: 'failed',
          error_message: (error as Error).message,
        });
      }
    });

    res.json({
      success: true,
      data: {
        task_id: exportTask.id,
        message: 'Knowledge base export started',
      },
    });
  } catch (error) {
    next(error);
  }
};
