import { Request, Response } from 'express';
import { Document, DocumentComment, User, TeamMember, Notification } from '../models';
import { getIO } from '../socket';

export class CommentController {
  async createComment(req: Request, res: Response): Promise<void> {
    const { documentId } = req.params;
    const { 
      commentType, 
      blockId, 
      anchorStartOffset, 
      anchorEndOffset, 
      anchorText,
      content, 
      parentId 
    } = req.body;
    const userId = (req as any).userId;

    try {
      const document = await Document.findOne({
        where: { id: documentId, is_deleted: false }
      });

      if (!document) {
        res.status(404).json({ success: false, error: '文档不存在' });
        return;
      }

      let depth = 0;
      if (parentId) {
        const parentComment = await DocumentComment.findByPk(parentId);
        if (!parentComment) {
          res.status(404).json({ success: false, error: '父评论不存在' });
          return;
        }
        if (parentComment.depth >= 3) {
          res.status(400).json({ success: false, error: '评论回复层级不能超过3级' });
          return;
        }
        depth = parentComment.depth + 1;
      }

      const contentHtml = this.renderMarkdown(content);
      const mentionedUsers = this.extractMentions(content);

      const comment = await DocumentComment.create({
        documentId,
        commentType,
        blockId,
        anchorStartOffset,
        anchorEndOffset,
        anchorText,
        parentId,
        depth,
        content,
        contentHtml,
        createdBy: userId
      });

      if (mentionedUsers.length > 0) {
        const teamMembers = await TeamMember.findAll({
          where: { teamId: document.teamId },
          include: [{ association: 'user', attributes: ['id', 'name'] }]
        });

        for (const member of teamMembers) {
          if (mentionedUsers.includes((member as any).user.name)) {
            await this.createMentionNotification(
              userId,
              (member as any).user.id,
              documentId,
              comment.id,
              content.substring(0, 50)
            );
          }
        }
      }

      if (parentId) {
        const parentComment = await DocumentComment.findByPk(parentId);
        if (parentComment && parentComment.createdBy !== userId) {
          await this.createReplyNotification(
            userId,
            parentComment.createdBy,
            documentId,
            comment.id,
            content.substring(0, 50)
          );
        }
      }

      const fullComment = await DocumentComment.findByPk(comment.id, {
        include: [
          { association: 'creator', attributes: ['id', 'name', 'avatarUrl'] }
        ]
      });

      const io = getIO();
      io.to(`doc:${documentId}`).emit('comment:new', fullComment);

      res.json({ success: true, data: fullComment });
    } catch (error) {
      console.error('创建评论失败:', error);
      res.status(500).json({ success: false, error: '创建评论失败' });
    }
  }

  private extractMentions(content: string): string[] {
    const mentionRegex = /@(\S+)/g;
    const mentions: string[] = [];
    let match;
    while ((match = mentionRegex.exec(content)) !== null) {
      mentions.push(match[1]);
    }
    return [...new Set(mentions)];
  }

  private renderMarkdown(content: string): string {
    return content
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>')
      .replace(/\*([^*]+)\*/g, '<em>$1</em>')
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\[([^\]]+)\]\(([^)]+)\)/g, '<a href="$2" target="_blank">$1</a>')
      .replace(/\n/g, '<br>');
  }

  private async createMentionNotification(
    fromUserId: string,
    toUserId: string,
    documentId: string,
    commentId: string,
    contentPreview: string
  ): Promise<void> {
    const fromUser = await User.findByPk(fromUserId, { attributes: ['id', 'name'] });

    await Notification.create({
      userId: toUserId,
      notificationType: 'mention',
      documentId,
      commentId,
      title: `${fromUser?.name || '某用户'} 在文档中@了你`,
      content: contentPreview,
      data: {
        fromUserId,
        fromUserName: fromUser?.name,
        commentId
      },
      actionUrl: `/document/${documentId}?comment=${commentId}`
    });

    const io = getIO();
    io.to(`user:${toUserId}`).emit('notification:new', {
      type: 'mention',
      fromUserName: fromUser?.name,
      contentPreview
    });
  }

  private async createReplyNotification(
    fromUserId: string,
    toUserId: string,
    documentId: string,
    commentId: string,
    contentPreview: string
  ): Promise<void> {
    const fromUser = await User.findByPk(fromUserId, { attributes: ['id', 'name'] });

    await Notification.create({
      userId: toUserId,
      notificationType: 'comment_reply',
      documentId,
      commentId,
      title: `${fromUser?.name || '某用户'} 回复了你的评论`,
      content: contentPreview,
      data: {
        fromUserId,
        fromUserName: fromUser?.name
      },
      actionUrl: `/document/${documentId}?comment=${commentId}`
    });

    const io = getIO();
    io.to(`user:${toUserId}`).emit('notification:new', {
      type: 'comment_reply',
      fromUserName: fromUser?.name,
      contentPreview
    });
  }

  async getComments(req: Request, res: Response): Promise<void> {
    const { documentId } = req.params;
    const { includeResolved = 'false', type } = req.query;
    const userId = (req as any).userId;

    try {
      const where: any = { documentId, parentId: null };

      if (includeResolved !== 'true') {
        where.isResolved = false;
      }

      if (type) {
        where.commentType = type;
      }

      const comments = await DocumentComment.findAll({
        where,
        include: [
          { 
            association: 'creator', 
            attributes: ['id', 'name', 'avatarUrl'] 
          },
          {
            association: 'replies',
            include: [{ association: 'creator', attributes: ['id', 'name', 'avatarUrl'] }],
            order: [['createdAt', 'ASC']]
          }
        ],
        order: [['createdAt', 'DESC']]
      });

      const unreadComments = comments.filter(
        c => !c.isResolved && c.createdBy !== userId
      );

      res.json({ success: true, data: { comments, unreadCount: unreadComments.length } });
    } catch (error) {
      console.error('获取评论失败:', error);
      res.status(500).json({ success: false, error: '获取评论失败' });
    }
  }

  async updateComment(req: Request, res: Response): Promise<void> {
    const { documentId, commentId } = req.params;
    const { content } = req.body;
    const userId = (req as any).userId;

    try {
      const comment = await DocumentComment.findOne({
        where: { id: commentId, documentId }
      });

      if (!comment) {
        res.status(404).json({ success: false, error: '评论不存在' });
        return;
      }

      if (comment.createdBy !== userId) {
        res.status(403).json({ success: false, error: '无权修改此评论' });
        return;
      }

      const contentHtml = this.renderMarkdown(content);

      await comment.update({ content, contentHtml });

      const updatedComment = await DocumentComment.findByPk(comment.id, {
        include: [
          { association: 'creator', attributes: ['id', 'name', 'avatarUrl'] }
        ]
      });

      const io = getIO();
      io.to(`doc:${documentId}`).emit('comment:update', updatedComment);

      res.json({ success: true, data: updatedComment });
    } catch (error) {
      console.error('更新评论失败:', error);
      res.status(500).json({ success: false, error: '更新评论失败' });
    }
  }

  async deleteComment(req: Request, res: Response): Promise<void> {
    const { documentId, commentId } = req.params;
    const userId = (req as any).userId;

    try {
      const comment = await DocumentComment.findOne({
        where: { id: commentId, documentId }
      });

      if (!comment) {
        res.status(404).json({ success: false, error: '评论不存在' });
        return;
      }

      const teamMember = await TeamMember.findOne({
        where: {
          teamId: (await Document.findByPk(documentId))?.teamId,
          userId
        }
      });

      const isTeamAdmin = teamMember?.role === 'admin';

      if (comment.createdBy !== userId && !isTeamAdmin) {
        res.status(403).json({ success: false, error: '无权删除此评论' });
        return;
      }

      await comment.destroy();

      const io = getIO();
      io.to(`doc:${documentId}`).emit('comment:delete', { id: commentId });

      res.json({ success: true });
    } catch (error) {
      console.error('删除评论失败:', error);
      res.status(500).json({ success: false, error: '删除评论失败' });
    }
  }

  async resolveComment(req: Request, res: Response): Promise<void> {
    const { documentId, commentId } = req.params;
    const { resolved } = req.body;
    const userId = (req as any).userId;

    try {
      const comment = await DocumentComment.findOne({
        where: { id: commentId, documentId }
      });

      if (!comment) {
        res.status(404).json({ success: false, error: '评论不存在' });
        return;
      }

      await comment.update({
        isResolved: resolved,
        resolvedBy: resolved ? userId : null,
        resolvedAt: resolved ? new Date() : null
      });

      const updatedComment = await DocumentComment.findByPk(comment.id, {
        include: [
          { association: 'creator', attributes: ['id', 'name', 'avatarUrl'] },
          {
            association: 'replies',
            include: [{ association: 'creator', attributes: ['id', 'name', 'avatarUrl'] }]
          }
        ]
      });

      const io = getIO();
      io.to(`doc:${documentId}`).emit('comment:resolve', {
        id: commentId,
        isResolved: resolved,
        resolvedBy: userId
      });

      res.json({ success: true, data: updatedComment });
    } catch (error) {
      console.error('标记评论状态失败:', error);
      res.status(500).json({ success: false, error: '标记评论状态失败' });
    }
  }

  async getTeamMembers(req: Request, res: Response): Promise<void> {
    const { teamId } = req.params;

    try {
      const members = await TeamMember.findAll({
        where: { teamId },
        include: [
          { 
            association: 'user', 
            attributes: ['id', 'name', 'nickname', 'avatarUrl'] 
          }
        ]
      });

      res.json({
        success: true,
        data: members.map(m => ({
          id: (m as any).user.id,
          name: (m as any).user.name,
          nickname: (m as any).user.nickname,
          avatarUrl: (m as any).user.avatarUrl,
          role: m.role
        }))
      });
    } catch (error) {
      console.error('获取团队成员失败:', error);
      res.status(500).json({ success: false, error: '获取团队成员失败' });
    }
  }
}

export const commentController = new CommentController();
