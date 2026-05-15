import React, { useState, useEffect } from 'react';
import { 
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, 
  BarChart, Bar, ResponsiveContainer, PieChart, Pie, Cell 
} from 'recharts';
import { alertApi, taskApi, workerApi } from '../services/api';
import { 
  Activity, 
  CheckCircle, 
  XCircle, 
  Clock, 
  Server,
  TrendingUp,
  AlertTriangle
} from 'lucide-react';

const Dashboard: React.FC = () => {
  const [dashboardData, setDashboardData] = useState<any>(null);
  const [tasks, setTasks] = useState<any[]>([]);
  const [workers, setWorkers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [dashboardRes, tasksRes, workersRes] = await Promise.all([
        alertApi.dashboard(),
        taskApi.list({ limit: 10 }),
        workerApi.list(),
      ]);

      setDashboardData(dashboardRes.data.data);
      setTasks(tasksRes.data.data?.items || []);
      setWorkers(workersRes.data.data?.items || []);
    } catch (error) {
      console.error('Failed to load dashboard data:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  const todayData = dashboardData?.today || {};
  const trendData = dashboardData?.trend || [];
  const topFailed = dashboardData?.top_failed || [];
  const workersData = dashboardData?.workers || {};

  const pieData = [
    { name: '成功', value: todayData.success_count || 0, color: '#10B981' },
    { name: '失败', value: todayData.failed_count || 0, color: '#EF4444' },
  ];

  const stats = [
    { 
      title: '今日执行次数', 
      value: todayData.total_executions || 0, 
      icon: Activity, 
      color: 'bg-blue-500',
      change: '+12%'
    },
    { 
      title: '成功次数', 
      value: todayData.success_count || 0, 
      icon: CheckCircle, 
      color: 'bg-green-500',
      change: '+8%'
    },
    { 
      title: '失败次数', 
      value: todayData.failed_count || 0, 
      icon: XCircle, 
      color: 'bg-red-500',
      change: '-5%'
    },
    { 
      title: '平均执行时长', 
      value: `${(todayData.avg_duration || 0).toFixed(2)}s`, 
      icon: Clock, 
      color: 'bg-yellow-500',
      change: '+2%'
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">仪表盘</h1>
        <button 
          onClick={loadData}
          className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition-colors"
        >
          刷新数据
        </button>
      </div>

      {/* 统计卡片 */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        {stats.map((stat, index) => (
          <div key={index} className="bg-white rounded-xl shadow-sm p-6">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-gray-500 text-sm">{stat.title}</p>
                <p className="text-3xl font-bold text-gray-800 mt-1">{stat.value}</p>
                <p className="text-green-500 text-sm mt-2 flex items-center">
                  <TrendingUp size={16} className="mr-1" />
                  {stat.change}
                </p>
              </div>
              <div className={`${stat.color} p-4 rounded-xl`}>
                <stat.icon size={24} className="text-white" />
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* 图表区域 */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* 执行趋势图 */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">24小时执行趋势</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={trendData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
              <XAxis dataKey="hour" stroke="#9CA3AF" />
              <YAxis stroke="#9CA3AF" />
              <Tooltip />
              <Legend />
              <Line 
                type="monotone" 
                dataKey="success_count" 
                stroke="#10B981" 
                strokeWidth={2}
                name="成功"
              />
              <Line 
                type="monotone" 
                dataKey="failed_count" 
                stroke="#EF4444" 
                strokeWidth={2}
                name="失败"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>

        {/* 成功失败比例饼图 */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">今日执行分布</h2>
          <ResponsiveContainer width="100%" height={250}>
            <PieChart>
              <Pie
                data={pieData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={5}
                dataKey="value"
              >
                {pieData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* 失败任务排行和Worker状态 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* 失败任务排行 */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
            <AlertTriangle size={20} className="text-yellow-500 mr-2" />
            失败任务排行 Top 10
          </h2>
          {topFailed.length > 0 ? (
            <div className="space-y-3">
              {topFailed.map((task: any, index: number) => (
                <div key={index} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                  <span className="font-medium text-gray-800">{task.name}</span>
                  <span className="text-red-500 font-semibold">{task.failed_count} 次失败</span>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-gray-500 text-center py-8">暂无失败任务</p>
          )}
        </div>

        {/* Worker状态 */}
        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center">
            <Server size={20} className="text-blue-500 mr-2" />
            Worker 状态
          </h2>
          <div className="grid grid-cols-2 gap-4 mb-4">
            <div className="bg-blue-50 p-4 rounded-lg text-center">
              <p className="text-3xl font-bold text-blue-600">{workersData.online || 0}</p>
              <p className="text-gray-600 text-sm">在线 Worker</p>
            </div>
            <div className="bg-gray-50 p-4 rounded-lg text-center">
              <p className="text-3xl font-bold text-gray-600">{workersData.total || 0}</p>
              <p className="text-gray-600 text-sm">总 Worker</p>
            </div>
          </div>
          {workers.slice(0, 5).map((worker: any) => (
            <div key={worker.id} className="flex items-center justify-between p-3 border-b border-gray-100 last:border-0">
              <div className="flex items-center">
                <div className={`w-3 h-3 rounded-full mr-3 ${
                  worker.status === 'online' ? 'bg-green-500' : 'bg-gray-400'
                }`} />
                <span className="font-medium text-gray-800">{worker.name}</span>
              </div>
              <span className="text-sm text-gray-500">
                {worker.current_tasks || 0} 个任务运行中
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
