import React, { useState, useEffect, useCallback } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { ArrowLeft, Plus, RefreshCw, Settings, Share2, Trash2, Loader2 } from 'lucide-react';
import { dashboardApi } from '../services/api';
import { joinDashboard, leaveDashboard, onDashboardData, offDashboardData, refreshDashboard } from '../services/socket';
import { Dashboard, Chart, ChartData, REFRESH_INTERVAL_OPTIONS } from '../types';
import DashboardViewer from '../components/DashboardViewer';
import toast from 'react-hot-toast';

export const DashboardPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [dashboard, setDashboard] = useState<Dashboard | null>(null);
  const [chartData, setChartData] = useState<Record<string, ChartData>>({});
  const [isLoading, setIsLoading] = useState(true);
  const [showAddChart, setShowAddChart] = useState(false);
  const [showSettings, setShowSettings] = useState(false);

  const loadDashboard = async () => {
    if (!id) return;
    setIsLoading(true);
    try {
      const response = await dashboardApi.getById(id);
      setDashboard(response.data);
      joinDashboard(id);
      const dataResponse = await dashboardApi.getAllChartsData(id);
      const dataMap: Record<string, ChartData> = {};
      dataResponse.data.forEach((item: ChartData) => {
        dataMap[item.chartId] = item;
      });
      setChartData(dataMap);
    } catch {
      toast.error('加载看板失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadDashboard();

    const handleDashboardData = (data: unknown) => {
      const typedData = data as { dashboardId: string; data: ChartData[] };
      const dataMap: Record<string, ChartData> = {};
      typedData.data.forEach((item) => {
        dataMap[item.chartId] = item;
      });
      setChartData(dataMap);
    };

    onDashboardData(handleDashboardData);

    return () => {
      if (id) {
        leaveDashboard(id);
      }
      offDashboardData(handleDashboardData);
    };
  }, [id]);

  const handleRefresh = useCallback((chartId: string) => {
    if (chartId && id) {
      refreshDashboard(id);
    }
  }, [id]);

  const handleSettings = useCallback((chart: Chart) => {
    toast.info('图表设置功能开发中');
  }, []);

  const handleDelete = async () => {
    if (!dashboard || !window.confirm('确定要删除这个看板吗？')) {
      return;
    }

    try {
      await dashboardApi.delete(dashboard.id);
      toast.success('看板已删除');
      navigate('/');
    } catch {
      toast.error('删除看板失败');
    }
  };

  const handleRefreshIntervalChange = async (interval: number) => {
    if (!dashboard) return;

    try {
      await dashboardApi.update(dashboard.id, { refreshInterval: interval });
      setDashboard({ ...dashboard, refreshInterval: interval });
      toast.success('刷新间隔已更新');
    } catch {
      toast.error('更新失败');
    }
  };

  if (isLoading || !dashboard) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-12 h-12 text-blue-600 animate-spin" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-4">
              <Link
                to="/"
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <ArrowLeft className="w-5 h-5" />
              </Link>
              <div>
                <h1 className="text-xl font-bold text-gray-900">{dashboard.title}</h1>
                {dashboard.description && (
                  <p className="text-sm text-gray-500">{dashboard.description}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2">
              <select
                value={dashboard.refreshInterval}
                onChange={(e) => handleRefreshIntervalChange(Number(e.target.value))}
                className="px-3 py-1.5 border border-gray-300 rounded-lg text-sm"
              >
                {REFRESH_INTERVAL_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              </select>

              <button
                onClick={() => id && refreshDashboard(id)}
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
                title="刷新"
              >
                <RefreshCw className="w-5 h-5" />
              </button>

              <button
                onClick={() => setShowAddChart(true)}
                className="flex items-center gap-2 px-3 py-1.5 bg-blue-600 text-white rounded-lg hover:bg-blue-700 text-sm"
              >
                <Plus className="w-4 h-4" />
                添加图表
              </button>

              <button
                onClick={() => setShowSettings(true)}
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <Settings className="w-5 h-5" />
              </button>

              <button
                onClick={handleDelete}
                className="p-2 text-red-500 hover:text-red-700 rounded-lg hover:bg-red-50"
              >
                <Trash2 className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="h-[calc(100vh-64px)]">
        <DashboardViewer
          dashboard={dashboard}
          onChartData={chartData}
          onChartRefresh={handleRefresh}
          onChartSettings={handleSettings}
          isEditable={true}
        />
      </main>
    </div>
  );
};

export default DashboardPage;
