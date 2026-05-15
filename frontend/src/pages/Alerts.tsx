import React, { useState, useEffect } from 'react';
import { Bell, Plus, Trash2, Check } from 'lucide-react';
import { alertApi } from '../services/api';

const Alerts: React.FC = () => {
  const [rules, setRules] = useState<any[]>([]);
  const [history, setHistory] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<'rules' | 'history'>('rules');
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [rulesRes, historyRes] = await Promise.all([
        alertApi.listRules(),
        alertApi.listHistory(),
      ]);
      setRules(rulesRes.data.data || []);
      setHistory(historyRes.data.data?.items || []);
    } catch (error) {
      console.error('Failed to load alerts:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleAcknowledge = async (id: number) => {
    try {
      await alertApi.acknowledge(id);
      alert('已确认');
      loadData();
    } catch (error) {
      alert('操作失败');
    }
  };

  const handleDeleteRule = async (id: number) => {
    if (!confirm('确定删除此告警规则吗？')) return;
    try {
      await alertApi.deleteRule(id);
      alert('已删除');
      loadData();
    } catch (error) {
      alert('删除失败');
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
        <h1 className="text-2xl font-bold text-gray-800">告警管理</h1>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus size={20} />
          <span>新建告警规则</span>
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm">
        <div className="border-b border-gray-200">
          <nav className="flex space-x-8 px-6">
            <button
              onClick={() => setActiveTab('rules')}
              className={`py-4 border-b-2 font-medium text-sm transition-colors ${
                activeTab === 'rules'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              告警规则 ({rules.length})
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`py-4 border-b-2 font-medium text-sm transition-colors ${
                activeTab === 'history'
                  ? 'border-blue-600 text-blue-600'
                  : 'border-transparent text-gray-500 hover:text-gray-700'
              }`}
            >
              告警历史 ({history.length})
            </button>
          </nav>
        </div>

        <div className="p-6">
          {activeTab === 'rules' && (
            <div className="space-y-4">
              {rules.map((rule: any) => (
                <div key={rule.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-4">
                    <div className={`p-2 rounded-lg ${
                      rule.type === 'failure_rate' ? 'bg-red-100' :
                      rule.type === 'latency' ? 'bg-yellow-100' : 'bg-blue-100'
                    }`}>
                      <Bell size={20} className={
                        rule.type === 'failure_rate' ? 'text-red-600' :
                        rule.type === 'latency' ? 'text-yellow-600' : 'text-blue-600'
                      } />
                    </div>
                    <div>
                      <h3 className="font-medium text-gray-800">{rule.name}</h3>
                      <p className="text-sm text-gray-500">
                        类型: {rule.type === 'failure_rate' ? '失败率' : rule.type === 'latency' ? '执行延迟' : 'Worker离线'}
                        {' | '}阈值: {rule.threshold}
                        {rule.notification_channel === 'email' ? ' | 邮件通知' : ' | Webhook通知'}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center space-x-3">
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      rule.status === 'enabled' ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                    }`}>
                      {rule.status === 'enabled' ? '已启用' : '已禁用'}
                    </span>
                    <button
                      onClick={() => handleDeleteRule(rule.id)}
                      className="p-2 text-red-600 hover:bg-red-50 rounded-lg"
                    >
                      <Trash2 size={18} />
                    </button>
                  </div>
                </div>
              ))}
              {rules.length === 0 && (
                <p className="text-center text-gray-500 py-8">暂无告警规则</p>
              )}
            </div>
          )}

          {activeTab === 'history' && (
            <div className="space-y-4">
              {history.map((item: any) => (
                <div key={item.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                  <div className="flex items-center space-x-4">
                    <div className="p-2 bg-red-100 rounded-lg">
                      <Bell size={20} className="text-red-600" />
                    </div>
                    <div>
                      <h3 className="font-medium text-gray-800">{item.rule_name}</h3>
                      <p className="text-sm text-gray-500">{item.message}</p>
                      <p className="text-xs text-gray-400">
                        触发时间: {item.triggered_at ? new Date(item.triggered_at).toLocaleString() : '-'}
                      </p>
                    </div>
                  </div>
                  {!item.acknowledged ? (
                    <button
                      onClick={() => handleAcknowledge(item.id)}
                      className="flex items-center space-x-1 px-3 py-1.5 bg-blue-600 text-white text-sm rounded-lg hover:bg-blue-700"
                    >
                      <Check size={14} />
                      <span>确认</span>
                    </button>
                  ) : (
                    <span className="text-sm text-gray-500">
                      已确认 by {item.acknowledged_by}
                    </span>
                  )}
                </div>
              ))}
              {history.length === 0 && (
                <p className="text-center text-gray-500 py-8">暂无告警历史</p>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Alerts;
