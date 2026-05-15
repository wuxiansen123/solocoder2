import React, { useState, useEffect } from 'react';
import { Server, Circle, Activity, Clock } from 'lucide-react';
import { workerApi } from '../services/api';

const Workers: React.FC = () => {
  const [workers, setWorkers] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadWorkers();
  }, []);

  const loadWorkers = async () => {
    try {
      const response = await workerApi.list();
      setWorkers(response.data.data?.items || []);
    } catch (error) {
      console.error('Failed to load workers:', error);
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

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">Worker 管理</h1>
        <div className="flex items-center space-x-2 text-sm text-gray-500">
          <Circle size={8} className="text-green-500 fill-green-500" />
          <span>在线: {workers.filter((w) => w.status === 'online').length}</span>
          <Circle size={8} className="text-gray-400 fill-gray-400 ml-4" />
          <span>离线: {workers.filter((w) => w.status !== 'online').length}</span>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {workers.map((worker: any) => (
          <div key={worker.id} className="bg-white rounded-xl shadow-sm p-6">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center space-x-3">
                <div className={`p-3 rounded-lg ${
                  worker.status === 'online' ? 'bg-green-100' : 'bg-gray-100'
                }`}>
                  <Server size={24} className={
                    worker.status === 'online' ? 'text-green-600' : 'text-gray-500'
                  } />
                </div>
                <div>
                  <h3 className="font-semibold text-gray-800">{worker.name}</h3>
                  <p className="text-sm text-gray-500">ID: {worker.id}</p>
                </div>
              </div>
              <span className={`flex items-center space-x-1 px-2 py-1 rounded-full text-xs font-medium ${
                worker.status === 'online' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
              }`}>
                <Circle size={8} className={
                  worker.status === 'online' ? 'text-green-500 fill-green-500' : 'text-gray-400 fill-gray-400'
                } />
                <span>{worker.status === 'online' ? '在线' : '离线'}</span>
              </span>
            </div>

            <div className="space-y-3">
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500 flex items-center space-x-1">
                  <Activity size={14} />
                  <span>当前任务数</span>
                </span>
                <span className="font-medium text-gray-800">{worker.current_tasks || 0}</span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500 flex items-center space-x-1">
                  <Clock size={14} />
                  <span>最后心跳</span>
                </span>
                <span className="font-medium text-gray-800">
                  {worker.last_heartbeat ? new Date(worker.last_heartbeat).toLocaleString() : '-'}
                </span>
              </div>
              <div className="flex items-center justify-between text-sm">
                <span className="text-gray-500">租户ID</span>
                <span className="font-medium text-gray-800">{worker.tenant_id}</span>
              </div>
            </div>

            {worker.status === 'online' && (
              <div className="mt-4 pt-4 border-t border-gray-100">
                <div className="flex items-center space-x-2">
                  <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse" />
                  <span className="text-xs text-green-600">运行中...</span>
                </div>
              </div>
            )}
          </div>
        ))}

        {workers.length === 0 && (
          <div className="col-span-full text-center py-12">
            <Server size={48} className="mx-auto text-gray-300 mb-4" />
            <p className="text-gray-500">暂无 Worker 节点</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default Workers;
