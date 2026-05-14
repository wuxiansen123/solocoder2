import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Plus, LayoutDashboard, Database, Settings, LogOut, User,
  Bell, FileText, LayoutGrid
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { dashboardApi } from '../services/api';
import { Dashboard } from '../types';
import toast from 'react-hot-toast';

export const HomePage: React.FC = () => {
  const { user, logout } = useAuth();
  const [dashboards, setDashboards] = useState<Dashboard[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [newTitle, setNewTitle] = useState('');

  const loadDashboards = async () => {
    try {
      const response = await dashboardApi.getAll();
      setDashboards(response.data);
    } catch {
      toast.error('加载看板失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboards();
  }, []);

  const handleCreate = async () => {
    if (!newTitle.trim()) {
      toast.error('请输入看板标题');
      return;
    }

    try {
      await dashboardApi.create({
        title: newTitle,
      });
      toast.success('看板创建成功');
      setShowCreateModal(false);
      setNewTitle('');
      loadDashboards();
    } catch {
      toast.error('创建看板失败');
    }
  };

  const handleLogout = async () => {
    await logout();
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <LayoutDashboard className="w-8 h-8 text-blue-600" />
              <h1 className="text-xl font-bold text-gray-900">实时监控看板</h1>
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/data-sources"
                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
              >
                <Database className="w-5 h-5" />
                <span className="hidden sm:inline">数据源</span>
              </Link>

              <Link
                to="/alerts"
                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
              >
                <Bell className="w-5 h-5" />
                <span className="hidden sm:inline">预警</span>
              </Link>

              <Link
                to="/reports"
                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
              >
                <FileText className="w-5 h-5" />
                <span className="hidden sm:inline">报告</span>
              </Link>

              <Link
                to="/templates"
                className="flex items-center gap-2 px-3 py-2 text-gray-600 hover:text-gray-900 rounded-lg hover:bg-gray-100"
              >
                <LayoutGrid className="w-5 h-5" />
                <span className="hidden sm:inline">模板</span>
              </Link>

              <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                <User className="w-4 h-4 text-blue-600" />
              </div>
              <span className="text-gray-700 hidden sm:inline">{user?.name}</span>
            </div>

              <button
                onClick={handleLogout}
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-900">我的看板</h2>
          <button
            onClick={() => setShowCreateModal(true)}
            className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
          >
            <Plus className="w-5 h-5" />
            新建看板
          </button>
        </div>

        {isLoading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
          </div>
        ) : dashboards.length === 0 ? (
          <div className="text-center py-12 bg-white rounded-xl border border-dashed border-gray-300">
            <LayoutDashboard className="w-16 h-16 text-gray-300 mx-auto mb-4" />
            <p className="text-gray-500 mb-4">还没有创建任何看板</p>
            <button
              onClick={() => setShowCreateModal(true)}
              className="text-blue-600 hover:text-blue-700 font-medium"
            >
              创建第一个看板
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {dashboards.map((dashboard) => (
              <Link
              key={dashboard.id}
              to={`/dashboard/${dashboard.id}`}
              className="block"
            >
              <div className="bg-white rounded-xl border border-gray-200 hover:border-blue-300 hover:shadow-lg transition-all cursor-pointer p-6">
                <h3 className="text-lg font-semibold text-gray-900 mb-2 truncate">
                  {dashboard.title}
                </h3>
                {dashboard.description && (
                  <p className="text-gray-500 text-sm mb-4 line-clamp-2">
                    {dashboard.description}
                  </p>
                )}
                <div className="flex items-center justify-between text-sm text-gray-400">
                  <span>{dashboard.charts?.length || 0} 个图表</span>
                  <span>
                    {new Date(dashboard.updatedAt).toLocaleDateString()}
                  </span>
                </div>
              </div>
            </Link>
            ))}
          </div>
        )}
      </main>

      {showCreateModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl p-6 w-full max-w-md mx-4">
            <h3 className="text-lg font-bold text-gray-900 mb-4">创建新看板</h3>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="输入看板标题"
              className="w-full px-4 py-3 border border-gray-300 rounded-lg mb-4 focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              autoFocus
            />
            <div className="flex justify-end gap-3">
              <button
                onClick={() => setShowCreateModal(false)}
                className="px-4 py-2 text-gray-600 hover:text-gray-900"
              >
                取消
              </button>
              <button
                onClick={handleCreate}
                className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                创建
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default HomePage;
