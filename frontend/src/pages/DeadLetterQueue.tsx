import React, { useState, useEffect } from 'react';
import { AlertTriangle, RefreshCw, SkipForward } from 'lucide-react';
import { deadLetterApi } from '../services/api';

const DeadLetterQueue: React.FC = () => {
  const [messages, setMessages] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedMessages, setSelectedMessages] = useState<number[]>([]);

  useEffect(() => {
    loadMessages();
  }, []);

  const loadMessages = async () => {
    try {
      const response = await deadLetterApi.list();
      setMessages(response.data.data?.items || []);
    } catch (error) {
      console.error('Failed to load dead letter messages:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleRetry = async (id: number) => {
    try {
      await deadLetterApi.retry(id);
      alert('重试成功');
      loadMessages();
    } catch (error) {
      alert('重试失败');
    }
  };

  const handleIgnore = async (id: number) => {
    try {
      await deadLetterApi.ignore(id);
      alert('已忽略');
      loadMessages();
    } catch (error) {
      alert('操作失败');
    }
  };

  const toggleSelectAll = () => {
    if (selectedMessages.length === messages.length) {
      setSelectedMessages([]);
    } else {
      setSelectedMessages(messages.map((m) => m.id));
    }
  };

  const toggleSelect = (id: number) => {
    if (selectedMessages.includes(id)) {
      setSelectedMessages(selectedMessages.filter((m) => m !== id));
    } else {
      setSelectedMessages([...selectedMessages, id]);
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
        <h1 className="text-2xl font-bold text-gray-800">死信队列</h1>
        <div className="flex items-center space-x-3">
          {selectedMessages.length > 0 && (
            <>
              <button className="flex items-center space-x-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700">
                <RefreshCw size={18} />
                <span>批量重试 ({selectedMessages.length})</span>
              </button>
              <button className="flex items-center space-x-2 px-4 py-2 bg-gray-600 text-white rounded-lg hover:bg-gray-700">
                <SkipForward size={18} />
                <span>批量忽略</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-6 py-3 text-left">
                <input
                  type="checkbox"
                  checked={selectedMessages.length === messages.length && messages.length > 0}
                  onChange={toggleSelectAll}
                  className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                />
              </th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">任务ID</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">任务名称</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">错误信息</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">重试次数</th>
              <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider">入队时间</th>
              <th className="px-6 py-3 text-right text-xs font-medium text-gray-500 uppercase tracking-wider">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-200">
            {messages.map((msg: any) => (
              <tr key={msg.id} className="hover:bg-gray-50">
                <td className="px-6 py-4">
                  <input
                    type="checkbox"
                    checked={selectedMessages.includes(msg.id)}
                    onChange={() => toggleSelect(msg.id)}
                    className="rounded border-gray-300 text-blue-600 focus:ring-blue-500"
                  />
                </td>
                <td className="px-6 py-4 text-sm text-gray-800">{msg.task_id}</td>
                <td className="px-6 py-4 text-sm text-gray-800">{msg.task_name || '-'}</td>
                <td className="px-6 py-4">
                  <div className="flex items-center space-x-2">
                    <AlertTriangle size={16} className="text-red-500" />
                    <span className="text-sm text-red-600 max-w-md truncate">{msg.error_message || '未知错误'}</span>
                  </div>
                </td>
                <td className="px-6 py-4 text-sm text-gray-800">{msg.retry_count || 0}</td>
                <td className="px-6 py-4 text-sm text-gray-600">
                  {msg.created_at ? new Date(msg.created_at).toLocaleString() : '-'}
                </td>
                <td className="px-6 py-4 text-right">
                  <div className="flex justify-end space-x-2">
                    <button
                      onClick={() => handleRetry(msg.id)}
                      className="px-3 py-1 text-sm bg-green-100 text-green-700 rounded-lg hover:bg-green-200"
                    >
                      重试
                    </button>
                    <button
                      onClick={() => handleIgnore(msg.id)}
                      className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
                    >
                      忽略
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {messages.length === 0 && (
          <div className="text-center py-12">
            <AlertTriangle size={48} className="mx-auto text-gray-300 mb-4" />
            <p className="text-gray-500">死信队列为空</p>
          </div>
        )}
      </div>
    </div>
  );
};

export default DeadLetterQueue;
