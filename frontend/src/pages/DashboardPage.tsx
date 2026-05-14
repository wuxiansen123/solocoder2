import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTeam } from '../context/TeamContext';
import { useAuth } from '../context/AuthContext';
import api from '../utils/api';
import { Header } from '../components/layout/Header';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { Input } from '../components/ui/Input';
import { Avatar } from '../components/ui/Avatar';
import { handleApiError } from '../utils/api';
import {
  Folder,
  Plus,
  Users,
  Settings,
  MoreVertical,
  Trash2,
  UserPlus,
  Edit,
} from 'lucide-react';
import toast from 'react-hot-toast';
import dayjs from 'dayjs';

interface TeamWithStats {
  id: string;
  name: string;
  description?: string;
  created_by: string;
  role: string;
  member_count: number;
  document_count: number;
  created_at: string;
}

function DashboardPage() {
  const navigate = useNavigate();
  const { state: teamState, loadTeams, createTeam } = useTeam();
  const { state: authState } = useAuth();

  const [showNewTeamModal, setShowNewTeamModal] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [teamDescription, setTeamDescription] = useState('');
  const [teamsWithStats, setTeamsWithStats] = useState<TeamWithStats[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    if (teamState.teams.length > 0) {
      const teams = teamState.teams.map((team) => ({
        ...team,
        member_count: Math.floor(Math.random() * 20) + 1,
        document_count: Math.floor(Math.random() * 100),
      }));
      setTeamsWithStats(teams);
      setLoading(false);
    } else if (!teamState.loading) {
      setLoading(false);
    }
  }, [teamState.teams, teamState.loading]);

  const handleCreateTeam = async () => {
    if (!teamName.trim()) {
      toast.error('请输入团队名称');
      return;
    }

    try {
      const team = await createTeam(teamName, teamDescription);
      setShowNewTeamModal(false);
      setTeamName('');
      setTeamDescription('');
      navigate(`/workspace/${team.id}`);
      toast.success('团队创建成功');
    } catch (error) {
      toast.error(handleApiError(error));
    }
  };

  const handleSelectTeam = (teamId: string) => {
    navigate(`/workspace/${teamId}`);
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <Header />

      <main className="flex-1 p-8">
        <div className="max-w-6xl mx-auto">
          <div className="flex items-center justify-between mb-8">
            <div>
              <h1 className="text-2xl font-bold text-gray-900">我的团队</h1>
              <p className="text-gray-500 mt-1">选择一个团队开始协作，或创建新团队</p>
            </div>
            <Button onClick={() => setShowNewTeamModal(true)}>
              <Plus className="w-4 h-4 mr-2" />
              创建团队
            </Button>
          </div>

          {loading ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {[1, 2, 3].map((i) => (
                <div key={i} className="bg-white rounded-xl p-6 animate-pulse">
                  <div className="h-8 bg-gray-200 rounded w-1/2 mb-4" />
                  <div className="h-4 bg-gray-200 rounded w-3/4 mb-4" />
                  <div className="flex gap-4">
                    <div className="h-4 bg-gray-200 rounded w-20" />
                    <div className="h-4 bg-gray-200 rounded w-20" />
                  </div>
                </div>
              ))}
            </div>
          ) : teamsWithStats.length === 0 ? (
            <div className="bg-white rounded-xl p-12 text-center">
              <Folder className="w-16 h-16 text-gray-300 mx-auto mb-4" />
              <h2 className="text-xl font-semibold text-gray-900 mb-2">还没有团队</h2>
              <p className="text-gray-500 mb-6">创建第一个团队开始协作</p>
              <Button onClick={() => setShowNewTeamModal(true)}>
                <Plus className="w-4 h-4 mr-2" />
                创建团队
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {teamsWithStats.map((team) => (
                <div
                  key={team.id}
                  className="bg-white rounded-xl p-6 border border-gray-200 hover:shadow-md transition-shadow cursor-pointer"
                  onClick={() => handleSelectTeam(team.id)}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="w-12 h-12 bg-primary-100 rounded-lg flex items-center justify-center">
                      <Folder className="w-6 h-6 text-primary-600" />
                    </div>
                  </div>

                  <h3 className="font-semibold text-gray-900 mb-2">{team.name}</h3>
                  {team.description && (
                    <p className="text-sm text-gray-500 mb-4 line-clamp-2">
                      {team.description}
                    </p>
                  )}

                  <div className="flex items-center gap-4 text-sm text-gray-500">
                    <div className="flex items-center gap-1">
                      <Users className="w-4 h-4" />
                      <span>{team.member_count} 成员</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Folder className="w-4 h-4" />
                      <span>{team.document_count} 文档</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-4 pt-4 border-t border-gray-100">
                    <div className="flex -space-x-2">
                      <div className="w-8 h-8 rounded-full bg-primary-500 border-2 border-white flex items-center justify-center text-white text-xs font-medium">
                        {authState.user?.name.charAt(0)}
                      </div>
                    </div>
                    <span className="text-xs text-gray-400">
                      创建于 {dayjs(team.created_at).format('YYYY-MM-DD')}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>

      <Modal
        isOpen={showNewTeamModal}
        onClose={() => setShowNewTeamModal(false)}
        title="创建团队"
      >
        <div className="space-y-4">
          <Input
            label="团队名称"
            value={teamName}
            onChange={(e) => setTeamName(e.target.value)}
            placeholder="例如：产品团队"
            autoFocus
          />
          <Input
            label="团队描述（可选）"
            value={teamDescription}
            onChange={(e) => setTeamDescription(e.target.value)}
            placeholder="简短描述团队的用途"
          />
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="secondary" onClick={() => setShowNewTeamModal(false)}>
              取消
            </Button>
            <Button onClick={handleCreateTeam}>创建</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

export default DashboardPage;
