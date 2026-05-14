import { Request, Response } from 'express';
import { Document, DocumentVersion, Operation } from '../models';
import { Op } from 'sequelize';
import redis from '../config/redis';

export interface VersionOpType {
  opType: 'insert' | 'delete' | 'format' | 'move_block' | 'add_block' | 'remove_block' | 'revert' | 'block_type_change' | 'block_update';
  blockId?: string;
  blockType?: string;
  offset?: number;
  length?: number;
  content?: string;
  fromIndex?: number;
  toIndex?: number;
  newType?: string;
  originalVersionId?: string;
  properties?: Record<string, any>;
  timestamp?: number;
}

export class OptimizedVersionController {
  private async replayOperationsToVersion(
    documentId: string,
    targetVersion: number
  ): Promise<any[]> {
    const allOperations = await Operation.findAll({
      where: {
        documentId,
        version: { [Op.lte]: targetVersion }
      },
      order: [['version', 'ASC'], ['createdAt', 'ASC']]
    });

    let blocks: any[] = [];
    const blockMap = new Map<string, any>();

    for (const op of allOperations) {
      const data = op.operationData as VersionOpType;
      if (!data) continue;

      switch (data.opType) {
        case 'add_block':
          if (data.blockId) {
            const newBlock = {
              id: data.blockId,
              type: data.blockType || 'paragraph',
              content: data.content || '',
              config: data.properties || {}
            };
            blockMap.set(data.blockId, newBlock);
            const insertIndex = data.toIndex !== undefined ? data.toIndex : blocks.length;
            blocks.splice(insertIndex, 0, newBlock);
          }
          break;

        case 'remove_block':
          if (data.blockId) {
            const removeIndex = blocks.findIndex(b => b.id === data.blockId);
            if (removeIndex !== -1) {
              blocks.splice(removeIndex, 1);
            }
            blockMap.delete(data.blockId);
          }
          break;

        case 'insert':
        case 'delete':
        case 'format':
        case 'block_update':
          if (data.blockId && blockMap.has(data.blockId)) {
            const block = blockMap.get(data.blockId)!;
            if (data.content !== undefined) {
              block.content = data.content;
            }
            if (data.properties) {
              block.config = { ...block.config, ...data.properties };
            }
          }
          break;

        case 'move_block':
          if (data.blockId && data.fromIndex !== undefined && data.toIndex !== undefined) {
            const fromIdx = Math.min(data.fromIndex, blocks.length - 1);
            if (fromIdx >= 0) {
              const [moved] = blocks.splice(fromIdx, 1);
              const toIdx = Math.min(data.toIndex, blocks.length);
              blocks.splice(toIdx, 0, moved);
            }
          }
          break;

        case 'block_type_change':
          if (data.blockId && blockMap.has(data.blockId)) {
            const block = blockMap.get(data.blockId)!;
            block.type = data.newType || block.type;
          }
          break;
      }
    }

    return blocks;
  }

  private async findCommonAncestorVersion(
    documentId: string,
    versionA: number,
    versionB: number
  ): Promise<number> {
    const minVersion = Math.min(versionA, versionB);
    
    const ancestorVersions = await DocumentVersion.findAll({
      where: {
        documentId,
        version: { [Op.lte]: minVersion }
      },
      order: [['version', 'DESC']],
      limit: 1
    });

    return ancestorVersions.length > 0 ? ancestorVersions[0].version : 0;
  }

  private computeBlockDiff(
    oldBlocks: any[],
    newBlocks: any[]
  ): Array<{
    type: 'added' | 'deleted' | 'modified';
    index: number;
    blockId?: string;
    oldContent?: string;
    newContent?: string;
    oldType?: string;
    newType?: string;
  }> {
    const diff: any[] = [];
    const oldMap = new Map(oldBlocks.map((b, i) => [b.id, { ...b, index: i }]));
    const newMap = new Map(newBlocks.map((b, i) => [b.id, { ...b, index: i }]));

    for (const [blockId, newBlock] of newMap) {
      if (!oldMap.has(blockId)) {
        diff.push({
          type: 'added',
          index: newBlock.index,
          blockId,
          newContent: newBlock.content,
          newType: newBlock.type
        });
      }
    }

    for (const [blockId, oldBlock] of oldMap) {
      if (!newMap.has(blockId)) {
        diff.push({
          type: 'deleted',
          index: oldBlock.index,
          blockId,
          oldContent: oldBlock.content,
          oldType: oldBlock.type
        });
      } else {
        const newBlock = newMap.get(blockId)!;
        const oldText = typeof oldBlock.content === 'string' 
          ? oldBlock.content 
          : JSON.stringify(oldBlock.content);
        const newText = typeof newBlock.content === 'string'
          ? newBlock.content
          : JSON.stringify(newBlock.content);

        if (oldText !== newText || oldBlock.type !== newBlock.type) {
          diff.push({
            type: 'modified',
            index: newBlock.index,
            blockId,
            oldContent: oldText.substring(0, 200),
            newContent: newText.substring(0, 200),
            oldType: oldBlock.type,
            newType: newBlock.type
          });
        }
      }
    }

    return diff.sort((a, b) => a.index - b.index);
  }

  async createVersion(req: Request, res: Response): Promise<void> {
    const { documentId, operations, baseVersion } = req.body;
    const userId = (req as any).userId;

    try {
      const document = await Document.findOne({
        where: { id: documentId, is_deleted: false }
      });

      if (!document) {
        res.status(404).json({ success: false, error: '文档不存在' });
        return;
      }

      const lastVersion = await DocumentVersion.findOne({
        where: { documentId },
        order: [['version', 'DESC']]
      });

      const newVersionNum = (lastVersion?.version || 0) + 1;

      const summary = this.generateVersionSummary(operations, lastVersion?.version || 0);

      const version = await DocumentVersion.create({
        documentId,
        version: newVersionNum,
        createdBy: userId,
        summary,
        operationsCount: operations?.length || 0,
        isIncremental: true
      });

      if (operations && operations.length > 0) {
        const timestamp = Date.now();
        const operationRecords = operations.map((op: VersionOpType, idx: number) => ({
          documentId,
          userId,
          operationType: op.opType,
          operationData: {
            ...op,
            timestamp: op.timestamp || timestamp + idx
          },
          version: newVersionNum,
          blockType: op.blockType
        }));

        await Operation.bulkCreate(operationRecords);
      }

      const cacheKey = `doc:versions:${documentId}`;
      await redis.del(cacheKey);

      res.json({ success: true, data: version });
    } catch (error) {
      console.error('创建版本失败:', error);
      res.status(500).json({ success: false, error: '创建版本失败' });
    }
  }

  private generateVersionSummary(operations: VersionOpType[], fromVersion: number): string {
    if (!operations || operations.length === 0) {
      return `版本 ${fromVersion + 1} - 无变更`;
    }

    const changes: string[] = [];
    const blockChanges = new Map<string, { type: string; count: number }>();

    for (const op of operations) {
      const blockType = op.blockType || '段落';
      
      switch (op.opType) {
        case 'insert':
        case 'add_block':
          if (!blockChanges.has(blockType)) {
            blockChanges.set(blockType, { type: 'add', count: 0 });
          }
          blockChanges.get(blockType)!.count++;
          break;
        case 'delete':
        case 'remove_block':
          if (!blockChanges.has(blockType)) {
            blockChanges.set(blockType, { type: 'delete', count: 0 });
          }
          blockChanges.get(blockType)!.count++;
          break;
        case 'format':
        case 'block_update':
          if (!blockChanges.has(blockType)) {
            blockChanges.set(blockType, { type: 'edit', count: 0 });
          }
          blockChanges.get(blockType)!.count++;
          break;
        case 'block_type_change':
          changes.push(`将${blockType}转换为${op.newType}`);
          break;
        case 'move_block':
          changes.push('调整了文档结构');
          break;
        case 'revert':
          changes.push('恢复到历史版本');
          break;
      }
    }

    for (const [blockType, info] of blockChanges.entries()) {
      if (info.type === 'add') {
        changes.push(`新增了${info.count}个${blockType}`);
      } else if (info.type === 'delete') {
        changes.push(`删除了${info.count}个${blockType}`);
      } else {
        changes.push(`编辑了${info.count}个${blockType}`);
      }
    }

    if (changes.length === 0) {
      return `版本 ${fromVersion + 1}`;
    }

    if (changes.length > 5) {
      return changes.slice(0, 5).join('，') + `，以及${changes.length - 5}处其他修改`;
    }

    return changes.join('，');
  }

  async getVersions(req: Request, res: Response): Promise<void> {
    const { documentId } = req.params;
    const { page = 1, limit = 20 } = req.query;

    try {
      const cacheKey = `doc:versions:${documentId}:${page}:${limit}`;
      const cached = await redis.get(cacheKey);
      
      if (cached) {
        res.json(JSON.parse(cached));
        return;
      }

      const offset = (Number(page) - 1) * Number(limit);

      const { count, rows } = await DocumentVersion.findAndCountAll({
        where: { documentId },
        attributes: ['id', 'version', 'summary', 'createdAt', 'createdBy', 'operationsCount', 'isMerged'],
        include: [
          {
            association: 'creator',
            attributes: ['id', 'name', 'avatarUrl']
          }
        ],
        order: [['version', 'DESC']],
        offset,
        limit: Number(limit)
      });

      const result = {
        success: true,
        data: {
          versions: rows,
          total: count,
          page: Number(page),
          pages: Math.ceil(count / Number(limit))
        }
      };

      await redis.setex(cacheKey, 60, JSON.stringify(result));

      res.json(result);
    } catch (error) {
      console.error('获取版本列表失败:', error);
      res.status(500).json({ success: false, error: '获取版本列表失败' });
    }
  }

  async getVersionContent(req: Request, res: Response): Promise<void> {
    const { documentId, versionId } = req.params;

    try {
      const version = await DocumentVersion.findOne({
        where: { id: versionId, documentId },
        attributes: ['id', 'version', 'summary', 'createdAt', 'createdBy', 'isMerged']
      });

      if (!version) {
        res.status(404).json({ success: false, error: '版本不存在' });
        return;
      }

      const blocks = await this.replayOperationsToVersion(documentId, version.version);

      res.json({
        success: true,
        data: {
          version,
          blocks,
          blockCount: blocks.length
        }
      });
    } catch (error) {
      console.error('获取版本内容失败:', error);
      res.status(500).json({ success: false, error: '获取版本内容失败' });
    }
  }

  async restoreVersion(req: Request, res: Response): Promise<void> {
    const { documentId, versionId } = req.params;
    const userId = (req as any).userId;

    try {
      const targetVersion = await DocumentVersion.findOne({
        where: { id: versionId, documentId }
      });

      if (!targetVersion) {
        res.status(404).json({ success: false, error: '版本不存在' });
        return;
      }

      const document = await Document.findOne({
        where: { id: documentId, is_deleted: false }
      });

      if (!document) {
        res.status(404).json({ success: false, error: '文档不存在' });
        return;
      }

      const lastVersion = await DocumentVersion.findOne({
        where: { documentId },
        order: [['version', 'DESC']]
      });

      const newVersionNum = (lastVersion?.version || 0) + 1;

      await DocumentVersion.create({
        documentId,
        version: newVersionNum,
        createdBy: userId,
        summary: `恢复到版本 ${targetVersion.version} - ${targetVersion.summary}`,
        operationsCount: 0,
        isIncremental: true
      });

      const restoredBlocks = await this.replayOperationsToVersion(documentId, targetVersion.version);

      await document.update({
        content: restoredBlocks,
        lastEditedBy: userId,
        lastEditedAt: new Date()
      });

      await Operation.create({
        documentId,
        userId,
        operationType: 'revert',
        operationData: {
          opType: 'revert',
          originalVersionId: targetVersion.id,
          originalVersionNumber: targetVersion.version
        },
        version: newVersionNum
      });

      const cacheKey = `doc:versions:${documentId}`;
      await redis.del(cacheKey);

      res.json({ 
        success: true, 
        data: {
          restored: true,
          versionId: targetVersion.id,
          versionNumber: targetVersion.version,
          blockCount: restoredBlocks.length
        }
      });
    } catch (error) {
      console.error('恢复版本失败:', error);
      res.status(500).json({ success: false, error: '恢复版本失败' });
    }
  }

  async compareVersions(req: Request, res: Response): Promise<void> {
    const { documentId } = req.params;
    const { leftVersionId, rightVersionId } = req.query;

    try {
      const leftVersion = await DocumentVersion.findOne({
        where: { id: leftVersionId, documentId },
        attributes: ['id', 'version', 'summary', 'createdAt', 'createdBy']
      });

      const rightVersion = await DocumentVersion.findOne({
        where: { id: rightVersionId, documentId },
        attributes: ['id', 'version', 'summary', 'createdAt', 'createdBy']
      });

      if (!leftVersion || !rightVersion) {
        res.status(404).json({ success: false, error: '版本不存在' });
        return;
      }

      const commonAncestor = await this.findCommonAncestorVersion(
        documentId,
        leftVersion.version,
        rightVersion.version
      );

      const [leftBlocks, rightBlocks] = await Promise.all([
        this.replayOperationsToVersion(documentId, leftVersion.version),
        this.replayOperationsToVersion(documentId, rightVersion.version)
      ]);

      const diff = this.computeBlockDiff(leftBlocks, rightBlocks);

      res.json({
        success: true,
        data: {
          left: {
            version: leftVersion.version,
            createdBy: leftVersion.createdBy,
            createdAt: leftVersion.createdAt
          },
          right: {
            version: rightVersion.version,
            createdBy: rightVersion.createdBy,
            createdAt: rightVersion.createdAt
          },
          commonAncestor,
          diff,
          statistics: {
            totalAdded: diff.filter(d => d.type === 'added').length,
            totalDeleted: diff.filter(d => d.type === 'deleted').length,
            totalModified: diff.filter(d => d.type === 'modified').length
          }
        }
      });
    } catch (error) {
      console.error('对比版本失败:', error);
      res.status(500).json({ success: false, error: '对比版本失败' });
    }
  }

  async aggregateOldVersions(documentId: string): Promise<{ merged: number; deleted: number }> {
    const thresholdDate = new Date();
    thresholdDate.setDate(thresholdDate.getDate() - 30);

    const versions = await DocumentVersion.findAll({
      where: {
        documentId,
        createdAt: { [Op.lt]: thresholdDate },
        isMerged: false
      },
      order: [['version', 'ASC']]
    });

    if (versions.length < 3) {
      return { merged: 0, deleted: 0 };
    }

    let mergedCount = 0;
    let deletedCount = 0;

    for (let i = 0; i < versions.length - 2; i += 3) {
      const group = versions.slice(i, i + 3);
      if (group.length < 3) break;

      const targetVersion = group[group.length - 1];
      
      const groupOperations = await Operation.findAll({
        where: {
          documentId,
          version: { [Op.in]: group.map(v => v.version) }
        }
      });

      const mergedSummary = `系统自动合并（版本 ${group[0].version}-${group[group.length - 1].version}）`;

      await targetVersion.update({
        summary: mergedSummary,
        isMerged: true,
        operationsCount: groupOperations.length
      });

      mergedCount++;

      if (group.length > 1) {
        const versionsToDelete = group.slice(0, group.length - 1);
        
        await Operation.destroy({
          where: {
            documentId,
            version: { [Op.in]: versionsToDelete.map(v => v.version) }
          }
        });

        await DocumentVersion.destroy({
          where: {
            id: { [Op.in]: versionsToDelete.map(v => v.id) }
          }
        });

        deletedCount += versionsToDelete.length;
      }
    }

    const cacheKey = `doc:versions:${documentId}`;
    await redis.del(cacheKey);

    return { merged: mergedCount, deleted: deletedCount };
  }

  async runVersionAggregationJob(): Promise<void> {
    console.log('[版本聚合任务] 开始执行...');

    const documents = await Document.findAll({
      where: { is_deleted: false },
      attributes: ['id'],
      raw: true
    });

    let totalMerged = 0;
    let totalDeleted = 0;

    for (const doc of documents) {
      const { merged, deleted } = await this.aggregateOldVersions(doc.id);
      totalMerged += merged;
      totalDeleted += deleted;
    }

    console.log(`[版本聚合任务] 完成！合并: ${totalMerged} 个版本组, 删除: ${totalDeleted} 个冗余版本`);
  }
}

export const versionController = new OptimizedVersionController();
