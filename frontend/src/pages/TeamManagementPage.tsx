import React, { useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { teamApi } from '../services/api';
import type { Team, TeamMember } from '../types';
import toast from 'react-hot-toast';

interface TeamManagementPageProps {}

const TeamManagementPage: React.FC<TeamManagementPageProps> = () => {
  const { teamId } = useParams<{ teamId: string }>();
  const navigate = useNavigate();
  const [team, setTeam] = useState<Team | null>(null);
  const [members, setMembers] = useState<TeamMember[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [invitationToken, setInvitationToken] = useState('');
  const [showInviteModal, setShowInviteModal] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);

  useEffect(() => {
    if (teamId) {
      loadTeam();
      loadMembers();
    }
  }, [teamId]);

  const loadTeam = async () => {
    if (!teamId) return;

    try {
      const response = await teamApi.getTeamById(teamId);
      if (response.data.success && response.data.data?.team) {
        const team = response.data.data.team;
        setTeam(team);
        setIsAdmin(team.role === 'admin');
      }
    } catch (error) {
      console.error('Failed to load team:', error);
      toast.error('加载团队信息失败');
    }
  };

  const loadMembers = async () => {
    if (!teamId) return;

    setIsLoading(true);
    try {
      const response = await teamApi.getMembers(teamId);
      if (response.data.success && response.data.data?.members) {
        setMembers(response.data.data.members);
      }
    } catch (error) {
      console.error('Failed to load members:', error);
    } finally {
      setIsLoading(false);
    }
  };

  const createInvitation = async () => {
    if (!teamId) return;

    try {
      const response = await teamApi.createInvitation(teamId);
      if (response.data.success && response.data.data?.invitation) {
        const invitation = response.data.data.invitation;
        const inviteUrl = `${window.location.origin}/teams/invitations/${invitation.token}/accept`;
        setInvitationToken(inviteUrl);
        setShowInviteModal(true);
      }
    } catch (error) {
      console.error('Failed to create invitation:', error);
      toast.error('创建邀请链接失败');
    }
  };

  const copyInvitation = () => {
    navigator.clipboard.writeText(invitationToken);
    toast.success('邀请链接已复制');
  };

  const updateMemberRole = async (memberId: string, role: 'admin' | 'editor' | 'viewer') => {
    if (!teamId) return;

    try {
      const response = await teamApi.updateMemberRole(teamId, memberId, role);
      if (response.data.success) {
        toast.success('角色已更新');
        loadMembers();
      }
    } catch (error) {
      console.error('Failed to update role:', error);
      toast.error('更新角色失败');
    }
  };

  const removeMember = async (memberId: string) => {
    if (!teamId) return;

    if (!confirm('确定移除该成员吗？')) return;

    try {
      const response = await teamApi.removeMember(teamId, memberId);
      if (response.data.success) {
        toast.success('成员已移除');
        loadMembers();
      }
    } catch (error) {
      console.error('Failed to remove member:', error);
      toast.error('移除成员失败');
    }
  };

  const getRoleLabel = (role: string) => {
    const labels: Record<string, string> = {
      admin: '管理员',
      editor: '编辑者',
      viewer: '查看者',
    };
    return labels[role] || role;
  };

  const getRoleBadgeClass = (role: string) => {
    const classes: Record<string, string> = {
      admin: 'bg-purple-100 text-purple-800',
      editor: 'bg-blue-100 text-blue-800',
      viewer: 'bg-gray-100 text-gray-800',
    };
    return classes[role] || 'bg-gray-100 text-gray-800';
  };

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto mb-4"></div>
          <p className="text-gray-500">加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <nav className="bg-white shadow-sm">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16 items-center">
            <div className="flex items-center space-x-4">
              <button
                onClick={() => navigate('/')}
                className="text-gray-500 hover:text-gray-700"
              >
                ← 返回
              </button>
              <h1 className="text-xl font-bold text-gray-900">
                {team?.name || '团队管理'}
              </h1>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-4xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 sm:px-0">
          <div className="bg-white rounded-lg shadow-sm border border-gray-200 overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-200 flex justify-between items-center">
              <h2 className="text-lg font-medium text-gray-900">团队成员</h2>
              {isAdmin && (
                <button
                  onClick={createInvitation}
                  className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md text-white bg-blue-600 hover:bg-blue-700"
                >
                  + 邀请成员
                </button>
              )}
            </div>

            {members.length === 0 ? (
              <div className="text-center py-12">
                <div className="text-4xl mb-4">👥</div>
                <h3 className="text-lg font-medium text-gray-900 mb-2">暂无成员</h3>
                <p className="text-gray-500">邀请成员加入团队</p>
              </div>
            ) : (
              <div className="divide-y divide-gray-200">
                {members.map((member) => (
                  <div
                    key={member.id}
                    className="px-6 py-4 flex items-center justify-between"
                  >
                    <div className="flex items-center">
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 font-medium">
                        {member.user?.name?.charAt(0)?.toUpperCase() || '?'}
                      </div>
                      <div className="ml-4">
                        <p className="text-sm font-medium text-gray-900">
                          {member.user?.name}
                        </p>
                        <p className="text-sm text-gray-500">
                          {member.user?.email}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center space-x-4">
                      {isAdmin && member.role !== 'admin' ? (
                        <select
                          value={member.role}
                          onChange={(e) =>
                            updateMemberRole(member.user!.id, e.target.value as any)
                          }
                          className="border border-gray-300 rounded-md px-3 py-1 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
                        >
                          <option value="editor">编辑者</option>
                          <option value="viewer">查看者</option>
                        </select>
                      ) : (
                        <span
                          className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${getRoleBadgeClass(
                            member.role
                          )}`}
                        >
                          {getRoleLabel(member.role)}
                        </span>
                      )}
                      {isAdmin && member.role !== 'admin' && (
                        <button
                          onClick={() => removeMember(member.user!.id)}
                          className="text-red-600 hover:text-red-800 text-sm"
                        >
                          移除
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="mt-6 bg-white rounded-lg shadow-sm border border-gray-200 p-6">
            <h2 className="text-lg font-medium text-gray-900 mb-4">角色说明</h2>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center mb-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-purple-100 text-purple-800">
                    管理员
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  管理团队成员、创建和编辑所有表单、管理所有提交数据
                </p>
              </div>
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center mb-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-blue-100 text-blue-800">
                    编辑者
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  创建和编辑表单、管理自己创建表单的提交数据
                </p>
              </div>
              <div className="border border-gray-200 rounded-lg p-4">
                <div className="flex items-center mb-2">
                  <span className="inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium bg-gray-100 text-gray-800">
                    查看者
                  </span>
                </div>
                <p className="text-sm text-gray-600">
                  仅可查看被授权的表单和数据，无法编辑或删除
                </p>
              </div>
            </div>
          </div>
        </div>
      </main>

      {showInviteModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-lg shadow-xl max-w-md w-full mx-4">
            <div className="px-6 py-4 border-b border-gray-200">
              <h3 className="text-lg font-medium text-gray-900">邀请链接</h3>
            </div>
            <div className="px-6 py-4">
              <p className="text-sm text-gray-600 mb-4">
                分享以下链接邀请成员加入团队（链接72小时有效）：
              </p>
              <div className="flex items-center space-x-2">
                <input
                  type="text"
                  value={invitationToken}
                  readOnly
                  className="flex-1 px-3 py-2 border border-gray-300 rounded-md text-sm bg-gray-50"
                />
                <button
                  onClick={copyInvitation}
                  className="px-4 py-2 border border-gray-300 rounded-md text-sm font-medium text-gray-700 bg-white hover:bg-gray-50"
                >
                  复制
                </button>
              </div>
            </div>
            <div className="px-6 py-4 bg-gray-50 rounded-b-lg flex justify-end">
              <button
                onClick={() => setShowInviteModal(false)}
                className="px-4 py-2 text-sm font-medium text-gray-700"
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

export default TeamManagementPage;
