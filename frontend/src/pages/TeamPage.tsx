import React, { useState, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { teamApi, boardApi } from '../services/api';
import { Team, Board, TeamMember } from '../types';

const TeamPage: React.FC = () => {
  const { teamId } = useParams<{ teamId: string }>();
  const [team, setTeam] = useState<Team | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [showBoardModal, setShowBoardModal] = useState(false);
  const [newBoardName, setNewBoardName] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [inviteLink, setInviteLink] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (teamId) {
      loadTeam();
      loadBoards();
      loadMembers();
    }
  }, [teamId]);

  const loadTeam = async () => {
    try {
      const response = await teamApi.getTeam(teamId!);
      if (response.data.success && response.data.data?.team) {
        setTeam(response.data.data.team);
      }
    } catch (error) {
      console.error('Failed to load team:', error);
    }
  };

  const loadBoards = async () => {
    try {
      const response = await boardApi.getTeamBoards(teamId!);
      if (response.data.success && response.data.data?.boards) {
        setBoards(response.data.data.boards);
      }
    } catch (error) {
      console.error('Failed to load boards:', error);
    }
  };

  const loadMembers = async () => {
    try {
      const response = await teamApi.getMembers(teamId!);
      if (response.data.success && response.data.data?.members) {
        setMembers(response.data.data.members);
      }
    } catch (error) {
      console.error('Failed to load members:', error);
    }
  };

  const handleCreateBoard = async () => {
    if (!newBoardName.trim()) return;

    setLoading(true);
    try {
      const response = await boardApi.createBoard(teamId!, newBoardName.trim());
      if (response.data.success) {
        setShowBoardModal(false);
        setNewBoardName('');
        loadBoards();
      }
    } catch (error) {
      console.error('Failed to create board:', error);
    } finally {
      setLoading(false);
    }
  };

  const generateInviteLink = async () => {
    try {
      const response = await teamApi.generateInviteLink(teamId!);
      if (response.data.success && response.data.data?.inviteUrl) {
        setInviteLink(response.data.data.inviteUrl);
        setShowInviteModal(true);
      }
    } catch (error) {
      console.error('Failed to generate invite link:', error);
    }
  };

  const copyInviteLink = () => {
    navigator.clipboard.writeText(inviteLink);
  };

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="bg-white shadow">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4">
          <div className="flex justify-between items-center">
            <div className="flex items-center space-x-4">
              <Link to="/" className="text-blue-600 hover:text-blue-500">
                ← 返回
              </Link>
              <h1 className="text-2xl font-bold text-gray-900">
                {team?.name}
              </h1>
            </div>
            <div className="flex space-x-3">
              <button
                onClick={generateInviteLink}
                className="btn btn-secondary"
              >
                邀请成员
              </button>
              <button
                onClick={() => setShowBoardModal(true)}
                className="btn btn-primary"
              >
                新建看板
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          <div className="lg:col-span-3">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">
              看板
            </h2>
            {boards.length === 0 ? (
              <div className="text-center py-12 bg-white rounded-lg shadow">
                <p className="text-gray-500 mb-4">该团队还没有看板</p>
                <button
                  onClick={() => setShowBoardModal(true)}
                  className="btn btn-primary"
                >
                  创建第一个看板
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {boards.map((board) => (
                  <Link
                    key={board.id}
                    to={`/boards/${board.id}`}
                    className="block p-6 bg-white rounded-lg shadow hover:shadow-md transition-shadow"
                  >
                    <h3 className="text-lg font-medium text-gray-900">
                      {board.name}
                    </h3>
                  </Link>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-1">
            <h2 className="text-xl font-semibold text-gray-800 mb-4">
              成员
            </h2>
            <div className="bg-white rounded-lg shadow p-4">
              {members.map((member) => (
                <div
                  key={member.userId}
                  className="flex items-center py-2 border-b border-gray-100 last:border-b-0"
                >
                  <div className="w-8 h-8 rounded-full bg-blue-500 flex items-center justify-center text-white text-sm">
                    {member.user.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="ml-3">
                    <p className="text-sm font-medium text-gray-900">
                      {member.user.name}
                    </p>
                    <p className="text-xs text-gray-500">
                      {member.role === 'admin'
                        ? '管理员'
                        : member.role === 'editor'
                        ? '编辑者'
                        : '查看者'}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </main>

      {showBoardModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-medium mb-4">创建新看板</h3>
            <input
              type="text"
              className="input mb-4"
              placeholder="看板名称"
              value={newBoardName}
              onChange={(e) => setNewBoardName(e.target.value)}
            />
            <div className="flex justify-end space-x-3">
              <button
                onClick={() => setShowBoardModal(false)}
                className="btn btn-secondary"
              >
                取消
              </button>
              <button
                onClick={handleCreateBoard}
                disabled={loading}
                className="btn btn-primary"
              >
                {loading ? '创建中...' : '创建'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showInviteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg p-6 w-full max-w-md">
            <h3 className="text-lg font-medium mb-4">邀请成员</h3>
            <p className="text-sm text-gray-600 mb-4">
              分享以下链接邀请成员加入团队（72小时内有效）
            </p>
            <div className="flex space-x-2">
              <input
                type="text"
                className="input flex-1"
                value={inviteLink}
                readOnly
              />
              <button
                onClick={copyInviteLink}
                className="btn btn-secondary"
              >
                复制
              </button>
            </div>
            <div className="flex justify-end mt-4">
              <button
                onClick={() => setShowInviteModal(false)}
                className="btn btn-primary"
              >
                关闭
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default TeamPage;
