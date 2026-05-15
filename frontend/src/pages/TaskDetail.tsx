import React, { useState, useEffect } from 'react';
import { useParams, Link } from 'react-router-dom';
import { ArrowLeft, Play, Clock, AlertCircle } from 'lucide-react';
import { taskApi } from '../services/api';

const TaskDetail: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [task, setTask] = useState<any>(null);
  const [instances, setInstances] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('overview');

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    try {
      const [taskRes, instancesRes] = await Promise.all([
        taskApi.get(parseInt(id!)),
        taskApi.instances({ task_id: id }),
      ]);
      setTask(taskRes.data.data);
      setInstances(instancesRes.data.data?.items || []);
    } catch (error) {
      console.error('Failed to load task data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleTrigger = async () => {
    try {
      await taskApi.trigger(parseInt(id!));
      alert('任务已触发');
    } catch (error) {
      alert('触发失败');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  if (!task) {
    return <div className="text-center py-12 text-gray-500">任务不存在</div>;
  }

  const tabs = [
    { id: 'overview', label: '概览' },
    { id: 'instances', label: '执行记录' },
    { id: 'versions', label: '版本管理' },
    { id: 'canary', label: '灰度发布' },
  ];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center space-x-4">
          <Link to="/tasks" className="p-2 hover:bg-gray-100 rounded-lg">
            <ArrowLeft size={20} className="text-gray-600" />
          </Link>
          <div>
            <h1 className="text-2xl font-bold text-gray-800">{task.name}</h1>
            <p className="text-gray-500">ID: {task.id}</p>
          </div>
        </div>
        <button
          onClick={handleTrigger}
          className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Play size={18} />
          <span>立即执行</span>
        </button>
      </div>

      {/* 标签页 */}
      <div className="bg-white rounded-xl shadow-sm">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`py-4 border-b-2 font-medium text-sm transition-colors ${
                  activeTab === tab.id
                    ? 'border-blue-600 text-blue-600'
                    : 'border-transparent text-gray-500 hover:text-gray-700'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </nav>
        </div>

        <div className="p-6">
          {activeTab === 'overview' && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-500">任务类型</p>
                  <p className="text-xl font-semibold text-gray-800 mt-1">{task.type?.toUpperCase()}</p>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-500">调度配置</p>
                  <p className="text-xl font-semibold text-gray-800 mt-1">
                    {task.cron_expression || `${task.interval_seconds}s` || `${task.delay_seconds}s`}
                  </p>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-500">超时时间</p>
                  <p className="text-xl font-semibold text-gray-800 mt-1">{task.timeout_seconds}s</p>
                </div>
                <div className="bg-gray-50 p-4 rounded-lg">
                  <p className="text-sm text-gray-500">重试次数</p>
                  <p className="text-xl font-semibold text-gray-800 mt-1">{task.retry_count}</p>
                </div>
              </div>

              <div className="bg-gray-50 p-4 rounded-lg">
                <p className="text-sm text-gray-500 mb-2">处理器 Key</p>
                <code className="text-sm bg-white px-3 py-2 rounded border border-gray-200 block">
                  {task.handler_key}
                </code>
              </div>

              <div className="bg-gray-50 p-4 rounded-lg">
                <p className="text-sm text-gray-500 mb-2">任务参数</p>
                <pre className="text-sm bg-white p-4 rounded border border-gray-200 overflow-x-auto">
                  {JSON.stringify(task.params || {}, null, 2)}
                </pre>
              </div>
            </div>
          )}

          {activeTab === 'instances' && (
            <div className="space-y-4">
              {instances.map((instance: any) => (
                <div key={instance.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-4">
                    <div className={`w-3 h-3 rounded-full ${
                      instance.status === 'success' ? 'bg-green-500' :
                      instance.status === 'failed' ? 'bg-red-500' :
                      instance.status === 'running' ? 'bg-blue-500' : 'bg-yellow-500'
                    }`} />
                    <div>
                      <p className="font-medium text-gray-800">ID: {instance.id}</p>
                      <p className="text-sm text-gray-500">
                        {instance.started_at ? new Date(instance.started_at).toLocaleString() : '-'}
                      </p>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      instance.status === 'success' ? 'bg-green-100 text-green-800' :
                      instance.status === 'failed' ? 'bg-red-100 text-red-800' :
                      instance.status === 'running' ? 'bg-blue-100 text-blue-800' : 'bg-yellow-100 text-yellow-800'
                    }`}>
                      {instance.status}
                    </span>
                  </div>
                </div>
              ))}
              {instances.length === 0 && (
                <p className="text-center text-gray-500 py-8">暂无执行记录</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default TaskDetail;
