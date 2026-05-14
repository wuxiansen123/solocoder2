import React, { useState, useEffect, useCallback } from 'react';
import { MessageSquare, Send, AtSign, Smile, CheckCircle, Undo2, ChevronDown, ChevronUp } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { DocumentComment, User } from '../../types';
import { Avatar } from '../ui/Avatar';
import { Button } from '../ui/Button';
import { Textarea } from '../ui/Textarea';

interface CommentPanelProps {
  documentId: string;
  currentUser: User;
  teamId: string;
}

interface TeamMember {
  id: string;
  name: string;
  nickname?: string;
  avatarUrl?: string;
  role: string;
}

const EMOJI_LIST = ['😄', '👍', '❤️', '🎉', '🔥', '✨', '💡', '🤔', '😊', '👏', '🙏', '🤝'];

export function CommentPanel({ documentId, currentUser, teamId }: CommentPanelProps) {
  const [comments, setComments] = useState<DocumentComment[]>([]);
  const [loading, setLoading] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [showMentionDropdown, setShowMentionDropdown] = useState(false);
  const [mentionSearch, setMentionSearch] = useState('');
  const [selectedMentionIndex, setSelectedMentionIndex] = useState(0);
  const [teamMembers, setTeamMembers] = useState<TeamMember[]>([]);
  const [showEmojiPicker, setShowEmojiPicker] = useState(false);
  const [replyingTo, setReplyingTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [includeResolved, setIncludeResolved] = useState(false);

  const fetchComments = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get(`/documents/${documentId}/comments?includeResolved=${includeResolved}`);
      if (res.data.success) {
        setComments(res.data.data.comments || []);
      }
    } catch (error) {
      console.error('获取评论失败:', error);
    } finally {
      setLoading(false);
    }
  }, [documentId, includeResolved]);

  const fetchTeamMembers = useCallback(async () => {
    try {
      const res = await apiClient.get(`/teams/${teamId}/members`);
      if (res.data.success) {
        setTeamMembers(res.data.data || []);
      }
    } catch (error) {
      console.error('获取团队成员失败:', error);
    }
  }, [teamId]);

  useEffect(() => {
    fetchComments();
    fetchTeamMembers();
  }, [fetchComments, fetchTeamMembers]);

  const filteredMembers = teamMembers.filter(m =>
    m.name.toLowerCase().includes(mentionSearch.toLowerCase()) ||
    (m.nickname && m.nickname.toLowerCase().includes(mentionSearch.toLowerCase()))
  );

  const handleInputChange = (value: string) => {
    setNewComment(value);

    const lines = value.split('\n');
    const lastLine = lines[lines.length - 1];
    const atIndex = lastLine.lastIndexOf('@');

    if (atIndex !== -1 && atIndex === lastLine.length - 1) {
      setShowMentionDropdown(true);
      setMentionSearch('');
      setSelectedMentionIndex(0);
    } else if (atIndex !== -1) {
      const search = lastLine.slice(atIndex + 1);
      if (!search.includes(' ')) {
        setShowMentionDropdown(true);
        setMentionSearch(search);
      } else {
        setShowMentionDropdown(false);
      }
    } else {
      setShowMentionDropdown(false);
    }
  };

  const insertMention = (member: TeamMember) => {
    const lines = newComment.split('\n');
    const lastLine = lines[lines.length - 1];
    const atIndex = lastLine.lastIndexOf('@');

    if (atIndex !== -1) {
      lines[lines.length - 1] = lastLine.slice(0, atIndex) + `@${member.name} `;
      setNewComment(lines.join('\n'));
    }

    setShowMentionDropdown(false);
  };

  const insertEmoji = (emoji: string) => {
    setNewComment(prev => prev + emoji);
    setShowEmojiPicker(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!showMentionDropdown) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedMentionIndex(prev => Math.min(prev + 1, filteredMembers.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedMentionIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter' && filteredMembers.length > 0) {
      e.preventDefault();
      insertMention(filteredMembers[selectedMentionIndex]);
    } else if (e.key === 'Escape') {
      setShowMentionDropdown(false);
    }
  };

  const submitComment = async () => {
    if (!newComment.trim()) return;

    try {
      const res = await apiClient.post(`/documents/${documentId}/comments`, {
        commentType: 'document',
        content: newComment.trim()
      });

      if (res.data.success) {
        setNewComment('');
        fetchComments();
      }
    } catch (error) {
      console.error('发表评论失败:', error);
    }
  };

  const submitReply = async (parentId: string) => {
    if (!replyText.trim()) return;

    try {
      const res = await apiClient.post(`/documents/${documentId}/comments`, {
        commentType: 'document',
        parentId,
        content: replyText.trim()
      });

      if (res.data.success) {
        setReplyText('');
        setReplyingTo(null);
        fetchComments();
      }
    } catch (error) {
      console.error('回复评论失败:', error);
    }
  };

  const toggleResolve = async (commentId: string, currentResolved: boolean) => {
    try {
      const res = await apiClient.patch(`/documents/${documentId}/comments/${commentId}/resolve`, {
        resolved: !currentResolved
      });

      if (res.data.success) {
        fetchComments();
      }
    } catch (error) {
      console.error('标记评论状态失败:', error);
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  const renderComment = (comment: DocumentComment, isReply: boolean = false) => (
    <div
      key={comment.id}
      className={`border rounded-lg p-4 ${
        comment.is_resolved ? 'bg-gray-50 border-gray-200' : 'bg-white border-gray-200'
      } ${isReply ? 'ml-8 mt-2' : ''}`}
    >
      <div className="flex items-start gap-3">
        <Avatar
          user={{
            id: comment.creator?.id || '',
            name: comment.creator?.name || '',
            avatar_url: comment.creator?.avatar
          }}
          size="sm"
        />
        <div className="flex-1 min-w-0">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="font-medium text-sm">{comment.creator?.name}</span>
              <span className="text-xs text-gray-400">{formatTime(comment.created_at)}</span>
              {comment.is_resolved && (
                <span className="text-xs px-2 py-0.5 bg-gray-200 text-gray-600 rounded">已解决</span>
              )}
            </div>
          </div>

          <div
            className={`mt-2 text-sm ${comment.is_resolved ? 'text-gray-400 line-through' : 'text-gray-700'}`}
            dangerouslySetInnerHTML={{ __html: comment.content_html || comment.content }}
          />

          <div className="flex items-center gap-4 mt-3">
            {!isReply && (
              <button
                onClick={() => {
                  setReplyingTo(replyingTo === comment.id ? null : comment.id);
                  setReplyText('');
                }}
                className="text-xs text-gray-500 hover:text-blue-600"
              >
                回复
              </button>
            )}
            <button
              onClick={() => toggleResolve(comment.id, comment.is_resolved)}
              className="text-xs flex items-center gap-1 text-gray-500 hover:text-green-600"
            >
              {comment.is_resolved ? (
                <><Undo2 className="w-3 h-3" /> 重新打开</>
              ) : (
                <><CheckCircle className="w-3 h-3" /> 标记已解决</>
              )}
            </button>
          </div>

          {replyingTo === comment.id && (
            <div className="mt-3 flex gap-2">
              <Textarea
                value={replyText}
                onChange={(e) => setReplyText(e.target.value)}
                placeholder="输入回复..."
                rows={2}
                className="text-sm"
              />
              <Button
                onClick={() => submitReply(comment.id)}
                disabled={!replyText.trim()}
              >
                发送
              </Button>
            </div>
          )}

          {comment.replies && comment.replies.length > 0 && (
            <div className="mt-2">
              {comment.replies.map(reply => renderComment(reply, true))}
            </div>
          )}
        </div>
      </div>
    </div>
  );

  return (
    <div className="h-full flex flex-col bg-white">
      <div className="p-4 border-b">
        <div className="flex items-center justify-between mb-4">
          <h3 className="font-semibold flex items-center gap-2">
            <MessageSquare className="w-5 h-5" />
            评论
            <span className="text-sm text-gray-400">({comments.length})</span>
          </h3>
          <label className="flex items-center gap-2 text-sm text-gray-500">
            <input
              type="checkbox"
              checked={includeResolved}
              onChange={(e) => setIncludeResolved(e.target.checked)}
            />
            显示已解决
          </label>
        </div>

        <div className="relative">
          <Textarea
            value={newComment}
            onChange={(e) => handleInputChange(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="输入评论... 使用 @ 提及成员"
            rows={3}
          />
          <div className="flex items-center justify-between mt-2">
            <div className="flex gap-2">
              <button
                onClick={() => setShowMentionDropdown(!showMentionDropdown)}
                className="p-1.5 rounded hover:bg-gray-100"
                title="@提及成员"
              >
                <AtSign className="w-4 h-4 text-gray-500" />
              </button>
              <div className="relative">
                <button
                  onClick={() => setShowEmojiPicker(!showEmojiPicker)}
                  className="p-1.5 rounded hover:bg-gray-100"
                  title="表情"
                >
                  <Smile className="w-4 h-4 text-gray-500" />
                </button>
                {showEmojiPicker && (
                  <div className="absolute bottom-full left-0 mb-2 p-2 bg-white border rounded-lg shadow-lg grid grid-cols-6 gap-1 z-10">
                    {EMOJI_LIST.map(emoji => (
                      <button
                        key={emoji}
                        onClick={() => insertEmoji(emoji)}
                        className="text-xl p-1 hover:bg-gray-100 rounded"
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            </div>
            <Button
              onClick={submitComment}
              disabled={!newComment.trim()}
            >
              <Send className="w-4 h-4 mr-1" />
              发表
            </Button>
          </div>

          {showMentionDropdown && filteredMembers.length > 0 && (
            <div className="absolute bottom-full left-0 mb-2 w-64 bg-white border rounded-lg shadow-lg max-h-48 overflow-y-auto z-10">
              {filteredMembers.map((member, index) => (
                <button
                  key={member.id}
                  onClick={() => insertMention(member)}
                  className={`w-full flex items-center gap-3 p-2 text-left hover:bg-gray-100 ${
                    index === selectedMentionIndex ? 'bg-blue-50' : ''
                  }`}
                >
                  <Avatar
                    user={{
                      id: member.id,
                      name: member.name,
                      avatar_url: member.avatarUrl
                    }}
                    size="sm"
                  />
                  <div>
                    <div className="text-sm font-medium">{member.name}</div>
                    {member.nickname && (
                      <div className="text-xs text-gray-400">{member.nickname}</div>
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        {loading ? (
          <div className="text-center text-gray-400 py-8">加载中...</div>
        ) : comments.length === 0 ? (
          <div className="text-center text-gray-400 py-8">
            <MessageSquare className="w-12 h-12 mx-auto mb-2 opacity-50" />
            <p>暂无评论</p>
          </div>
        ) : (
          comments.map(comment => renderComment(comment))
        )}
      </div>
    </div>
  );
}
