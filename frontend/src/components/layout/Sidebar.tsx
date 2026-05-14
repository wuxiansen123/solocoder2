import React, { useState } from 'react';
import { Link, useParams, useNavigate } from 'react-router-dom';
import { useTeam } from '../../context/TeamContext';
import { useAuth } from '../../context/AuthContext';
import { Modal } from '../ui/Modal';
import { Input } from '../ui/Input';
import { Button } from '../ui/Button';
import { DropdownMenu } from '../ui/DropdownMenu';
import {
  Folder,
  FileText,
  Star,
  Clock,
  Trash2,
  Plus,
  ChevronDown,
  ChevronRight,
  MoreVertical,
  Settings,
  UserPlus,
} from 'lucide-react';
import api from '../../utils/api';
import toast from 'react-hot-toast';

interface Document {
  id: string;
  title: string;
  parent_id?: string;
  is_starred: boolean;
  children?: Document[];
}

interface SidebarProps {
  teamId: string;
  documents: Document[];
  currentDocId?: string;
  onSelectDoc: (docId: string) => void;
  onRefresh: () => void;
}

export function Sidebar({ teamId, documents, currentDocId, onSelectDoc, onRefresh }: SidebarProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [showNewDocModal, setShowNewDocModal] = useState(false);
  const [showNewFolderModal, setShowNewFolderModal] = useState(false);
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [showTeamSettingsModal, setShowTeamSettingsModal] = useState(false);
  const [newDocTitle, setNewDocTitle] = useState('');
  const [newFolderTitle, setNewFolderTitle] = useState('');
  const [invitation, setInvitation] = useState<{ token: string; url: string } | null>(null);
  const navigate = useNavigate();
  const { state: teamState } = useTeam();
  const { state: authState } = useAuth();

  const toggleExpand = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const createDocument = async (parentId?: string) => {
    try {
      const response = await api.post(`/workspace/${teamId}/documents`, {
        title: newDocTitle || '未命名文档',
        parent_id: parentId,
      });
      setShowNewDocModal(false);
      setNewDocTitle('');
      onRefresh();
      navigate(`/workspace/${teamId}/document/${response.data.data.document.id}`);
      toast.success('文档创建成功');
    } catch (error) {
      toast.error('创建文档失败');
    }
  };

  const createFolder = async () => {
    try {
      await api.post(`/workspace/${teamId}/documents`, {
        title: newFolderTitle || '新建文件夹',
        parent_id: null,
        is_folder: true,
      });
      setShowNewFolderModal(false);
      setNewFolderTitle('');
      onRefresh();
      toast.success('文件夹创建成功');
    } catch (error) {
      toast.error('创建文件夹失败');
    }
  };

  const createInvitation = async () => {
    try {
      const response = await api.post(`/teams/${teamId}/invitations`, {
        expires_in_days: 7,
        max_uses: 10,
      });
      const token = response.data.data.invitation.token;
      setInvitation({
        token,
        url: `${window.location.origin}/invite/${token}`,
      });
    } catch (error) {
      toast.error('创建邀请链接失败');
    }
  };

  const copyInviteLink = () => {
    if (invitation?.url) {
      navigator.clipboard.writeText(invitation.url);
      toast.success('链接已复制到剪贴板');
    }
  };

  const renderDocumentTree = (docs: Document[], level: number = 0) => {
    return docs.map((doc) => (
      <div key={doc.id}>
        <div
          className={`document-tree-item flex items-center gap-2 px-2 py-1.5 cursor-pointer rounded-lg ${
            currentDocId === doc.id ? 'active' : ''
          }`}
          style={{ paddingLeft: `${level * 16 + 8}px` }}
          onClick={() => onSelectDoc(doc.id)}
        >
          {doc.children && doc.children.length > 0 ? (
            <button
              onClick={(e) => {
                e.stopPropagation();
                toggleExpand(doc.id);
              }}
              className="p-0.5 hover:bg-gray-200 rounded"
            >
              {expandedIds.has(doc.id) ? (
                <ChevronDown className="w-4 h-4 text-gray-500" />
              ) : (
                <ChevronRight className="w-4 h-4 text-gray-500" />
              )}
            </button>
          ) : (
            <div className="w-5" />
          )}
          <FileText className="w-4 h-4 text-gray-500 flex-shrink-0" />
          <span className="text-sm truncate flex-1">{doc.title}</span>
          {doc.is_starred && <Star className="w-3.5 h-3.5 text-yellow-500 fill-yellow-500 flex-shrink-0" />}
        </div>
        {doc.children && doc.children.length > 0 && expandedIds.has(doc.id) && (
          <div>{renderDocumentTree(doc.children, level + 1)}</div>
        )}
      </div>
    ));
  };

  return (
    <>
      <aside className="w-64 bg-white border-r border-gray-200 flex flex-col h-full">
        <div className="p-4 border-b border-gray-200">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Folder className="w-5 h-5 text-primary-600" />
              <span className="font-medium text-gray-900">{teamState.currentTeam?.name}</span>
            </div>
            <DropdownMenu
              items={[
                {
                  label: '邀请成员',
                  icon: <UserPlus className="w-4 h-4" />,
                  onClick: () => {
                    setShowInviteModal(true);
                    createInvitation();
                  },
                },
                {
                  label: '团队设置',
                  icon: <Settings className="w-4 h-4" />,
                  onClick: () => setShowTeamSettingsModal(true),
                },
              ]}
              trigger={<MoreVertical className="w-4 h-4 text-gray-500" />}
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          <div className="space-y-1 mb-4">
            <Link
              to={`/workspace/${teamId}`}
              className="document-tree-item flex items-center gap-2 px-2 py-1.5 rounded-lg"
            >
              <FileText className="w-4 h-4 text-gray-500" />
              <span className="text-sm">所有文档</span>
            </Link>
            <Link
              to={`/workspace/${teamId}?view=starred`}
              className="document-tree-item flex items-center gap-2 px-2 py-1.5 rounded-lg"
            >
              <Star className="w-4 h-4 text-gray-500" />
              <span className="text-sm">收藏文档</span>
            </Link>
            <Link
              to={`/workspace/${teamId}?view=recent`}
              className="document-tree-item flex items-center gap-2 px-2 py-1.5 rounded-lg"
            >
              <Clock className="w-4 h-4 text-gray-500" />
              <span className="text-sm">最近打开</span>
            </Link>
            <Link
              to="/trash"
              className="document-tree-item flex items-center gap-2 px-2 py-1.5 rounded-lg"
            >
              <Trash2 className="w-4 h-4 text-gray-500" />
              <span className="text-sm">回收站</span>
            </Link>
          </div>

          <div className="flex items-center justify-between px-2 py-2">
            <span className="text-xs font-medium text-gray-500">文档树</span>
            <div className="flex gap-1">
              <button
                onClick={() => setShowNewDocModal(true)}
                className="p-1 hover:bg-gray-100 rounded transition-colors"
                title="新建文档"
              >
                <Plus className="w-4 h-4 text-gray-500" />
              </button>
            </div>
          </div>

          <div className="space-y-0.5">{renderDocumentTree(documents)}</div>
        </div>
      </aside>

      <Modal isOpen={showNewDocModal} onClose={() => setShowNewDocModal(false)} title="新建文档">
        <div className="space-y-4">
          <Input
            label="文档标题"
            value={newDocTitle}
            onChange={(e) => setNewDocTitle(e.target.value)}
            placeholder="请输入文档标题"
            autoFocus
          />
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setShowNewDocModal(false)}>
              取消
            </Button>
            <Button onClick={() => createDocument()}>创建</Button>
          </div>
        </div>
      </Modal>

      <Modal isOpen={showInviteModal} onClose={() => setShowInviteModal(false)} title="邀请成员">
        <div className="space-y-4">
          {invitation ? (
            <>
              <p className="text-sm text-gray-600">复制以下链接发送给团队成员：</p>
              <div className="flex gap-2">
                <Input value={invitation.url} readOnly className="flex-1" />
                <Button onClick={copyInviteLink}>复制</Button>
              </div>
              <p className="text-xs text-gray-500">
                该链接7天内有效，最多可使用10次。
              </p>
            </>
          ) : (
            <div className="flex justify-center py-8">
              <div className="w-8 h-8 animate-spin rounded-full border-2 border-gray-200 border-t-primary-600" />
            </div>
          )}
        </div>
      </Modal>

      <Modal
        isOpen={showTeamSettingsModal}
        onClose={() => setShowTeamSettingsModal(false)}
        title="团队设置"
      >
        <div className="space-y-4">
          <p className="text-sm text-gray-500">团队设置功能开发中...</p>
        </div>
      </Modal>
    </>
  );
}
