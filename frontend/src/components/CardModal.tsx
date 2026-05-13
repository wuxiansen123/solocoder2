import React, { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Card, BoardColumn, Priority, Comment, Attachment } from '../types';
import { cardApi, commentApi, fileApi } from '../services/api';
import { emitCardUpdate, emitCardDelete, emitCommentCreate } from '../services/socket';

interface CardModalProps {
  card: Card;
  columns: BoardColumn[];
  onClose: () => void;
  onUpdated: (card: Card) => void;
  onDeleted: (cardId: string) => void;
}

const CardModal: React.FC<CardModalProps> = ({
  card: initialCard,
  columns,
  onClose,
  onUpdated,
  onDeleted,
}) => {
  const { boardId } = useParams<{ boardId: string }>();
  const [card, setCard] = useState<Card>(initialCard);
  const [title, setTitle] = useState(initialCard.title);
  const [description, setDescription] = useState(initialCard.description || '');
  const [priority, setPriority] = useState<Priority>(initialCard.priority);
  const [columnId, setColumnId] = useState(initialCard.columnId);
  const [dueDate, setDueDate] = useState(
    initialCard.dueDate ? new Date(initialCard.dueDate).toISOString().split('T')[0] : ''
  );
  const [assigneeId, setAssigneeId] = useState<string | null>(initialCard.assigneeId);
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [saving, setSaving] = useState(false);
  const [showConflictModal, setShowConflictModal] = useState(false);
  const [conflictCard, setConflictCard] = useState<Card | null>(null);

  useEffect(() => {
    loadComments();
    loadAttachments();
  }, [card.id]);

  const loadComments = async () => {
    try {
      const response = await commentApi.getComments(boardId!, card.id);
      if (response.data.success && response.data.data?.comments) {
        setComments(response.data.data.comments);
      }
    } catch (error) {
      console.error('Failed to load comments:', error);
    }
  };

  const loadAttachments = async () => {
    try {
      const response = await cardApi.getCardAttachments(boardId!, card.id);
      if (response.data.success && response.data.data?.attachments) {
        setAttachments(response.data.data.attachments);
      }
    } catch (error) {
      console.error('Failed to load attachments:', error);
    }
  };

  const handleSave = async () => {
    setSaving(true);

    try {
      const response = await cardApi.updateCard(boardId!, card.id, {
        title,
        description,
        priority,
        columnId,
        dueDate: dueDate || null,
        assigneeId,
        version: card.version,
      });

      if (response.data.success && response.data.data?.card) {
        const updatedCard = response.data.data.card;
        setCard(updatedCard);
        onUpdated(updatedCard);
        emitCardUpdate({ boardId, card: updatedCard });
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string; version?: number } } };
      
      if (err.response?.data?.error?.includes('冲突')) {
        try {
          const latestResponse = await cardApi.getCard(boardId!, card.id);
          if (latestResponse.data.success && latestResponse.data.data?.card) {
            setConflictCard(latestResponse.data.data.card);
            setShowConflictModal(true);
          }
        } catch {
          // ignore
        }
      } else {
        alert(err.response?.data?.error || '保存失败');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleForceSave = async () => {
    if (!conflictCard) return;

    try {
      const response = await cardApi.updateCard(boardId!, card.id, {
        title,
        description,
        priority,
        columnId,
        dueDate: dueDate || null,
        assigneeId,
        version: conflictCard.version,
      });

      if (response.data.success && response.data.data?.card) {
        const updatedCard = response.data.data.card;
        setCard(updatedCard);
        onUpdated(updatedCard);
        emitCardUpdate({ boardId, card: updatedCard });
        setShowConflictModal(false);
        setConflictCard(null);
      }
    } catch (error: unknown) {
      const err = error as { response?: { data?: { error?: string } } };
      alert(err.response?.data?.error || '保存失败');
    }
  };

  const handleDelete = async () => {
    if (!confirm('确定要删除这张卡片吗？')) return;

    try {
      const response = await cardApi.deleteCard(boardId!, card.id);
      if (response.data.success) {
        emitCardDelete({ boardId, cardId: card.id });
        onDeleted(card.id);
      }
    } catch (error) {
      console.error('Failed to delete card:', error);
    }
  };

  const handleAddComment = async () => {
    if (!newComment.trim()) return;

    try {
      const response = await commentApi.createComment(boardId!, card.id, {
        content: newComment.trim(),
      });

      if (response.data.success && response.data.data?.comment) {
        setNewComment('');
        setComments((prev) => [...prev, response.data.data!.comment]);
        emitCommentCreate({ boardId, comment: response.data.data.comment });
      }
    } catch (error) {
      console.error('Failed to create comment:', error);
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 10 * 1024 * 1024) {
      alert('文件大小不能超过10MB');
      return;
    }

    const allowedTypes = ['image/jpeg', 'image/png', 'application/pdf'];
    if (!allowedTypes.includes(file.type)) {
      alert('只支持jpg、png和pdf格式');
      return;
    }

    try {
      const uploadResponse = await fileApi.uploadFile(boardId!, file);
      if (uploadResponse.data.success && uploadResponse.data.data?.file) {
        const attachResponse = await cardApi.attachFile(
          boardId!,
          card.id,
          uploadResponse.data.data.file.id
        );
        if (attachResponse.data.success) {
          loadAttachments();
        }
      }
    } catch (error) {
      console.error('Failed to upload file:', error);
    }

    e.target.value = '';
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b">
          <div className="flex justify-between items-start">
            <input
              type="text"
              className="text-xl font-semibold text-gray-900 border-none focus:ring-0 flex-1"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="卡片标题"
            />
            <button
              onClick={onClose}
              className="ml-4 text-gray-500 hover:text-gray-700"
            >
              ✕
            </button>
          </div>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">
              描述
            </label>
            <textarea
              className="input h-32"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="支持Markdown格式"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                优先级
              </label>
              <select
                className="input"
                value={priority}
                onChange={(e) => setPriority(e.target.value as Priority)}
              >
                <option value="urgent">紧急</option>
                <option value="high">高</option>
                <option value="medium">中</option>
                <option value="low">低</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                列
              </label>
              <select
                className="input"
                value={columnId}
                onChange={(e) => setColumnId(e.target.value)}
              >
                {columns.map((col) => (
                  <option key={col.id} value={col.id}>
                    {col.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                截止日期
              </label>
              <input
                type="date"
                className="input"
                value={dueDate}
                onChange={(e) => setDueDate(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              附件
            </label>
            <div className="space-y-2">
              {attachments.map((attachment) => (
                <div
                  key={attachment.id}
                  className="flex items-center justify-between p-2 bg-gray-50 rounded"
                >
                  <span className="text-sm text-gray-700">
                    {attachment.name}
                  </span>
                  <a
                    href={`/api/files/${attachment.filePath}`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="text-blue-600 hover:text-blue-500 text-sm"
                  >
                    下载
                  </a>
                </div>
              ))}
              <label className="block">
                <span className="btn btn-secondary text-sm">
                  上传附件
                </span>
                <input
                  type="file"
                  className="hidden"
                  accept=".jpg,.jpeg,.png,.pdf"
                  onChange={handleFileUpload}
                />
              </label>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">
              评论
            </label>
            <div className="space-y-3 mb-4 max-h-48 overflow-y-auto">
              {comments.map((comment) => (
                <div key={comment.id} className="bg-gray-50 p-3 rounded">
                  <div className="flex items-center space-x-2 mb-1">
                    <div className="w-6 h-6 rounded-full bg-blue-500 flex items-center justify-center text-white text-xs">
                      {comment.author.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="text-sm font-medium text-gray-900">
                      {comment.author.name}
                    </span>
                    <span className="text-xs text-gray-500">
                      {new Date(comment.createdAt).toLocaleString('zh-CN')}
                    </span>
                  </div>
                  <p className="text-sm text-gray-700">{comment.content}</p>
                </div>
              ))}
            </div>
            <div className="flex space-x-2">
              <input
                type="text"
                className="input flex-1"
                placeholder="添加评论..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
              />
              <button
                onClick={handleAddComment}
                className="btn btn-primary"
              >
                发送
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 border-t flex justify-between">
          <button
            onClick={handleDelete}
            className="btn bg-red-600 hover:bg-red-700 text-white"
          >
            删除卡片
          </button>
          <div className="flex space-x-3">
            <button onClick={onClose} className="btn btn-secondary">
              取消
            </button>
            <button
              onClick={handleSave}
              disabled={saving}
              className="btn btn-primary"
            >
              {saving ? '保存中...' : '保存'}
            </button>
          </div>
        </div>
      </div>

      {showConflictModal && conflictCard && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-[60]">
          <div className="bg-white rounded-lg p-6 w-full max-w-lg">
            <h3 className="text-lg font-semibold text-red-600 mb-4">
              编辑冲突
            </h3>
            <p className="text-gray-600 mb-4">
              这张卡片已被其他用户修改。以下是最新内容：
            </p>
            <div className="bg-gray-50 p-4 rounded mb-4">
              <h4 className="font-medium text-gray-900">
                {conflictCard.title}
              </h4>
              {conflictCard.description && (
                <p className="text-sm text-gray-600 mt-2">
                  {conflictCard.description}
                </p>
              )}
            </div>
            <p className="text-gray-600 mb-4">
              是否用您的修改覆盖最新内容？
            </p>
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => {
                  setShowConflictModal(false);
                  setConflictCard(null);
                }}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button
                onClick={handleForceSave}
                className="btn bg-red-600 hover:bg-red-700 text-white"
              >
                覆盖保存
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default CardModal;
