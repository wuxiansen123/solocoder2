import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useTeam } from '../context/TeamContext';
import { formApi } from '../services/api';
import type { Form } from '../types';

const HomePage: React.FC = () => {
  const { state: authState, logout } = useAuth();
  const { state: teamState, loadTeams } = useTeam();
  const [forms, setForms] = useState<Form[]>([]);
  const [loadingForms, setLoadingForms] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    loadTeams();
  }, [loadTeams]);

  useEffect(() => {
    if (teamState.currentTeam) {
      loadForms(teamState.currentTeam.id);
    }
  }, [teamState.currentTeam]);

  const loadForms = async (teamId: string) => {
    setLoadingForms(true);
    try {
      const response = await formApi.getTeamForms(teamId);
      if (response.data.success && response.data.data?.forms) {
        setForms(response.data.data.forms);
      }
    } catch (error) {
      console.error('Failed to load forms:', error);
    } finally {
      setLoadingForms(false);
    }
  };

  const createNewForm = async () => {
    if (!teamState.currentTeam) return;

    const formTitle = `新表单 ${new Date().toLocaleDateString()}`;
    try {
      const response = await formApi.createForm(teamState.currentTeam.id, {
        title: formTitle,
      });
      if (response.data.success && response.data.data?.form) {
        navigate(`/forms/${response.data.data.form.id}/design`);
      }
    } catch (error) {
      console.error('Failed to create form:', error);
    }
  };

  const getStatusBadge = (status: Form['status']) => {
    const styles = {
      draft: 'bg-yellow-100 text-yellow-800',
      published: 'bg-green-100 text-green-800',
      closed: 'bg-gray-100 text-gray-800',
    };
    const labels = {
      draft: '草稿',
      published: '已发布',
      closed: '已关闭',
    };
    return (
      <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${styles[status]}`}>
        {labels[status]}
      </span>
    );
  };

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  if (authState.isLoading || teamState.isLoading) {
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
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between h-16">
            <div className="flex items-center">
              <h1 className="text-xl font-bold text-gray-900">在线表单构建平台</h1>
            </div>
            <div className="flex items-center space-x-4">
              <select
                value={teamState.currentTeam?.id || ''}
                onChange={(e) => {
                  const team = teamState.teams.find((t) => t.id === e.target.value);
                  if (team) {
                    navigate(`/teams/${team.id}`);
                  }
                }}
                className="border border-gray-300 rounded-md px-3 py-1.5 text-sm focus:outline-none focus:ring-blue-500 focus:border-blue-500"
              >
                {teamState.teams.map((team) => (
                  <option key={team.id} value={team.id}>
                    {team.name}
                  </option>
                ))}
              </select>
              <span className="text-sm text-gray-600">{authState.user?.name}</span>
              <button
                onClick={handleLogout}
                className="text-sm text-gray-600 hover:text-gray-900"
              >
                退出登录
              </button>
            </div>
          </div>
        </div>
      </nav>

      <main className="max-w-7xl mx-auto py-6 sm:px-6 lg:px-8">
        <div className="px-4 py-6 sm:px-0">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900">我的表单</h2>
            <button
              onClick={createNewForm}
              className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500"
            >
              + 创建新表单
            </button>
          </div>

          {loadingForms ? (
            <div className="text-center py-12">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
              <p className="text-gray-500">加载表单中...</p>
            </div>
          ) : forms.length === 0 ? (
            <div className="text-center py-12 bg-white rounded-lg shadow-sm border border-gray-200">
              <div className="text-4xl mb-4">📝</div>
              <h3 className="text-lg font-medium text-gray-900 mb-2">还没有表单</h3>
              <p className="text-gray-500 mb-4">创建您的第一个表单，开始收集数据</p>
              <button
                onClick={createNewForm}
                className="inline-flex items-center px-4 py-2 border border-transparent text-sm font-medium rounded-md shadow-sm text-white bg-blue-600 hover:bg-blue-700"
              >
                创建新表单
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {forms.map((form) => (
                <div
                  key={form.id}
                  className="bg-white rounded-lg shadow-sm border border-gray-200 hover:shadow-md transition-shadow"
                >
                  <div className="p-4">
                    <div className="flex justify-between items-start mb-2">
                      <h3 className="text-lg font-medium text-gray-900 truncate">
                        {form.title}
                      </h3>
                      {getStatusBadge(form.status)}
                    </div>
                    {form.description && (
                      <p className="text-sm text-gray-500 mb-3 line-clamp-2">
                        {form.description}
                      </p>
                    )}
                    <div className="flex justify-between items-center text-sm text-gray-500">
                      <span>提交: {form.submissionsCount}</span>
                      <span>{new Date(form.updatedAt).toLocaleDateString()}</span>
                    </div>
                  </div>
                  <div className="border-t border-gray-200 px-4 py-3 bg-gray-50 rounded-b-lg">
                    <div className="flex space-x-2">
                      <Link
                        to={`/forms/${form.id}/design`}
                        className="flex-1 text-center px-3 py-1.5 text-sm font-medium text-blue-600 hover:text-blue-700"
                      >
                        设计
                      </Link>
                      <Link
                        to={`/forms/${form.id}/submissions`}
                        className="flex-1 text-center px-3 py-1.5 text-sm font-medium text-gray-600 hover:text-gray-700"
                      >
                        数据
                      </Link>
                      {form.status === 'published' && (
                        <button
                          onClick={() => {
                            const url = `${window.location.origin}/form/${form.id}`;
                            navigator.clipboard.writeText(url);
                            alert('分享链接已复制');
                          }}
                          className="flex-1 text-center px-3 py-1.5 text-sm font-medium text-green-600 hover:text-green-700"
                        >
                          分享
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};

export default HomePage;
