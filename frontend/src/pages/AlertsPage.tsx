import React, { useState, useEffect } from 'react';
import {
  Bell, BellRing, AlertTriangle, CheckCircle, Clock,
  Plus, Edit, Trash2, RefreshCw, Play, Pause, ChevronRight,
  Database, LayoutDashboard, Settings, LogOut, User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { alertApi, AlertRule, AlertEvent, AlertStats, COMPARISON_OPTIONS, NotificationChannel } from '../services/alertApi';
import toast from 'react-hot-toast';

const AlertsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'rules' | 'events'>('rules');
  const [rules, setRules] = useState<AlertRule[]>([]);
  const [events, setEvents] = useState<AlertEvent[]>([]);
  const [stats, setStats] = useState<AlertStats | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [showRuleModal, setShowRuleModal] = useState(false);
  const [editingRule, setEditingRule] = useState<AlertRule | null>(null);
  const [showEventDetail, setShowEventDetail] = useState<AlertEvent | null>(null);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [rulesRes, eventsRes, statsRes] = await Promise.all([
        alertApi.getRules({ pageSize: 100 }),
        alertApi.getEvents({ pageSize: 50 }),
        alertApi.getStats(),
      ]);
      setRules(rulesRes.data.items || []);
      setEvents(eventsRes.data.items || []);
      setStats(statsRes.data);
    } catch {
      toast.error('加载数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleToggleRule = async (rule: AlertRule) => {
    try {
      await alertApi.toggleRule(rule.id, !rule.isEnabled);
      toast.success(rule.isEnabled ? '规则已禁用' : '规则已启用');
      loadData();
    } catch {
      toast.error('操作失败');
    }
  };

  const handleDeleteRule = async (rule: AlertRule) => {
    if (!confirm(`确定要删除规则 "${rule.name}" 吗？`)) return;
    try {
      await alertApi.deleteRule(rule.id);
      toast.success('规则已删除');
      loadData();
    } catch {
      toast.error('删除失败');
    }
  };

  const handleAcknowledge = async (event: AlertEvent) => {
    try {
      await alertApi.acknowledgeEvent(event.id);
      toast.success('告警已确认');
      loadData();
    } catch {
      toast.error('操作失败');
    }
  };

  const handleResolve = async (event: AlertEvent) => {
    try {
      await alertApi.resolveEvent(event.id);
      toast.success('告警已解决');
      loadData();
    } catch {
      toast.error('操作失败');
    }
  };

  const comparisonLabel = (comparison: string) => {
    const opt = COMPARISON_OPTIONS.find((o) => o.value === comparison);
    return opt ? `${opt.label} (${opt.symbol})` : comparison;
  };

  const statusBadge = (status: string) => {
    const styles: Record<string, string> = {
      firing: 'bg-red-100 text-red-800',
      acknowledged: 'bg-yellow-100 text-yellow-800',
      resolved: 'bg-green-100 text-green-800',
      sent: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800',
      pending: 'bg-gray-100 text-gray-800',
    };
    return styles[status] || 'bg-gray-100 text-gray-800';
  };

  const getStatusIcon = (status: string) => {
    switch (status) {
      case 'firing': return <BellRing className="w-5 h-5 text-red-500" />;
      case 'acknowledged': return <Clock className="w-5 h-5 text-yellow-500" />;
      case 'resolved': return <CheckCircle className="w-5 h-5 text-green-500" />;
      default: return <AlertTriangle className="w-5 h-5 text-gray-500" />;
    }
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <Bell className="w-8 h-8 text-red-500" />
              <h1 className="text-xl font-bold text-gray-900">智能预警中心</h1>
            </div>

            <div className="flex items-center gap-4">
              <button
                onClick={loadData}
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
                disabled={isLoading}
              >
                <RefreshCw className={`w-5 h-5 ${isLoading ? 'animate-spin' : ''}`} />
              </button>

              <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-blue-100 rounded-full flex items-center justify-center">
                  <User className="w-4 h-4 text-blue-600" />
                </div>
                <span className="text-gray-700 hidden sm:inline">{user?.name}</span>
              </div>

              <button
                onClick={logout}
                className="p-2 text-gray-500 hover:text-gray-700 rounded-lg hover:bg-gray-100"
              >
                <LogOut className="w-5 h-5" />
              </button>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {stats && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">活跃规则</p>
                  <p className="text-3xl font-bold text-blue-600">{stats.activeRules}</p>
                </div>
                <div className="w-12 h-12 bg-blue-100 rounded-full flex items-center justify-center">
                  <Settings className="w-6 h-6 text-blue-600" />
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">近期告警</p>
                  <p className="text-3xl font-bold text-orange-600">{stats.totalEvents}</p>
                </div>
                <div className="w-12 h-12 bg-orange-100 rounded-full flex items-center justify-center">
                  <Bell className="w-6 h-6 text-orange-600" />
                </div>
              </div>
            </div>
            <div className="bg-white rounded-xl border border-gray-200 p-6">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm text-gray-500">进行中</p>
                  <p className="text-3xl font-bold text-red-600">{stats.firingEvents}</p>
                </div>
                <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                  <BellRing className="w-6 h-6 text-red-600" />
                </div>
              </div>
            </div>
          </div>
        )}

        <div className="bg-white rounded-xl border border-gray-200 mb-6">
          <div className="flex border-b border-gray-200">
            <button
              onClick={() => setActiveTab('rules')}
              className={`px-6 py-4 font-medium transition ${activeTab === 'rules' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              告警规则 ({rules.length})
            </button>
            <button
              onClick={() => setActiveTab('events')}
              className={`px-6 py-4 font-medium transition ${activeTab === 'events' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              告警事件 ({events.length})
            </button>
          </div>

          <div className="p-6">
            {activeTab === 'rules' ? (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold">告警规则管理</h3>
                  <button
                    onClick={() => { setEditingRule(null); setShowRuleModal(true); }}
                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 transition"
                  >
                    <Plus className="w-5 h-5" />
                    新建规则
                  </button>
                </div>

                {rules.length === 0 ? (
                  <div className="text-center py-12">
                    <Bell className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500 mb-4">还没有创建任何告警规则</p>
                    <button
                      onClick={() => { setEditingRule(null); setShowRuleModal(true); }}
                      className="text-blue-600 hover:text-blue-700 font-medium"
                    >
                      创建第一条规则
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    {rules.map((rule) => (
                      <div key={rule.id} className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            {rule.isEnabled ? (
                              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                                <Play className="w-5 h-5 text-green-600" />
                              </div>
                            ) : (
                              <div className="w-10 h-10 bg-gray-100 rounded-lg flex items-center justify-center">
                                <Pause className="w-5 h-5 text-gray-500" />
                              </div>
                            )}
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-semibold text-gray-900">{rule.name}</h4>
                                <span className={`px-2 py-0.5 text-xs rounded-full ${rule.isEnabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                                  {rule.isEnabled ? '运行中' : '已禁用'}
                                </span>
                                {rule.anomalyDetection && (
                                  <span className="px-2 py-0.5 text-xs rounded-full bg-purple-100 text-purple-700">
                                    智能检测
                                  </span>
                                )}
                              </div>
                              <p className="text-sm text-gray-500 mt-1">
                                {rule.metricField} {comparisonLabel(rule.comparison)} {rule.thresholdValue}
                                {rule.thresholdUnit === 'percentage' ? '%' : ''}
                              </p>
                              <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                                <span>评估间隔: {rule.evaluationInterval}分钟</span>
                                <span>静默期: {rule.silencePeriod}分钟</span>
                                <span>通知渠道: {rule.notificationChannels?.length || 0}个</span>
                              </div>
                              {rule.lastTriggeredAt && (
                                <p className="text-xs text-gray-400 mt-1">
                                  最近触发: {new Date(rule.lastTriggeredAt).toLocaleString('zh-CN')}
                                </p>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleToggleRule(rule)}
                              className={`p-2 rounded-lg transition ${rule.isEnabled ? 'text-yellow-600 hover:bg-yellow-50' : 'text-green-600 hover:bg-green-50'}`}
                              title={rule.isEnabled ? '禁用' : '启用'}
                            >
                              {rule.isEnabled ? <Pause className="w-5 h-5" /> : <Play className="w-5 h-5" />}
                            </button>
                            <button
                              onClick={() => { setEditingRule(rule); setShowRuleModal(true); }}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              title="编辑"
                            >
                              <Edit className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => handleDeleteRule(rule)}
                              className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition"
                              title="删除"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            ) : (
              <>
                <h3 className="text-lg font-semibold mb-4">告警事件历史</h3>

                {events.length === 0 ? (
                  <div className="text-center py-12">
                    <CheckCircle className="w-16 h-16 text-green-300 mx-auto mb-4" />
                    <p className="text-gray-500">暂无告警事件</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {events.map((event) => (
                      <div key={event.id} className="border border-gray-200 rounded-lg p-4 hover:border-blue-300 transition cursor-pointer" onClick={() => setShowEventDetail(event)}>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-3">
                            {getStatusIcon(event.status)}
                            <div>
                              <div className="flex items-center gap-2">
                                <h4 className="font-medium text-gray-900">
                                  {event.alertRule?.name || '告警规则'}
                                </h4>
                                <span className={`px-2 py-0.5 text-xs rounded-full ${statusBadge(event.status)}`}>
                                  {event.status === 'firing' ? '触发中' : event.status === 'acknowledged' ? '已确认' : '已解决'}
                                </span>
                              </div>
                              <p className="text-sm text-gray-500">
                                当前值: {event.triggerValue} | 阈值: {event.thresholdValue}
                              </p>
                              <p className="text-xs text-gray-400 mt-1">
                                触发时间: {new Date(event.triggeredAt).toLocaleString('zh-CN')}
                              </p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {event.status === 'firing' && (
                              <>
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleAcknowledge(event); }}
                                  className="px-3 py-1 text-sm text-yellow-600 bg-yellow-50 rounded hover:bg-yellow-100 transition"
                                >
                                  确认
                                </button>
                                <button
                                  onClick={(e) => { e.stopPropagation(); handleResolve(event); }}
                                  className="px-3 py-1 text-sm text-green-600 bg-green-50 rounded hover:bg-green-100 transition"
                                >
                                  解决
                                </button>
                              </>
                            )}
                            <ChevronRight className="w-5 h-5 text-gray-400" />
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {showRuleModal && (
        <AlertRuleModal
          rule={editingRule}
          onClose={() => setShowRuleModal(false)}
          onSuccess={() => { setShowRuleModal(false); loadData(); }}
        />
      )}

      {showEventDetail && (
        <EventDetailModal
          event={showEventDetail}
          onClose={() => setShowEventDetail(null)}
          onAcknowledge={() => handleAcknowledge(showEventDetail)}
          onResolve={() => handleResolve(showEventDetail)}
        />
      )}
    </div>
  );
};

interface RuleModalProps {
  rule: AlertRule | null;
  onClose: () => void;
  onSuccess: () => void;
}

const AlertRuleModal: React.FC<RuleModalProps> = ({ rule, onClose, onSuccess }) => {
  const [formData, setFormData] = useState<Partial<AlertRule>>({
    name: '',
    description: '',
    sqlQuery: '',
    metricField: 'value',
    comparison: 'gt',
    thresholdValue: 0,
    thresholdUnit: 'absolute',
    evaluationInterval: 5,
    silencePeriod: 30,
    notificationChannels: [],
    isEnabled: true,
    anomalyDetection: false,
    anomalyWindowSize: 24,
    anomalySensitivity: 2.0,
    ...rule,
  });

  const [channelType, setChannelType] = useState<'email' | 'webhook' | 'dingtalk' | 'wechat_robot'>('email');
  const [channelConfig, setChannelConfig] = useState({ email: '', webhook: '' });

  const handleSubmit = async () => {
    if (!formData.name || !formData.sqlQuery || !formData.metricField) {
      toast.error('请填写必填字段');
      return;
    }

    try {
      if (rule) {
        await alertApi.updateRule(rule.id, formData);
        toast.success('规则已更新');
      } else {
        await alertApi.createRule(formData);
        toast.success('规则已创建');
      }
      onSuccess();
    } catch {
      toast.error('保存失败');
    }
  };

  const addChannel = () => {
    const newChannel: NotificationChannel = {
      type: channelType,
      config: {},
    };

    if (channelType === 'email') {
      newChannel.config = { to: channelConfig.email };
    } else if (channelType === 'webhook') {
      newChannel.config = { url: channelConfig.webhook };
    } else {
      newChannel.config = { webhookUrl: channelConfig.webhook };
    }

    setFormData({
      ...formData,
      notificationChannels: [...(formData.notificationChannels || []), newChannel],
    });
    setChannelConfig({ email: '', webhook: '' });
  };

  const removeChannel = (index: number) => {
    const channels = [...(formData.notificationChannels || [])];
    channels.splice(index, 1);
    setFormData({ ...formData, notificationChannels: channels });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-bold text-gray-900">
            {rule ? '编辑告警规则' : '新建告警规则'}
          </h3>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">规则名称 *</label>
            <input
              type="text"
              value={formData.name || ''}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              placeholder="例如：订单量下降告警"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">SQL查询 *</label>
            <textarea
              value={formData.sqlQuery || ''}
              onChange={(e) => setFormData({ ...formData, sqlQuery: e.target.value })}
              rows={4}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent font-mono text-sm"
              placeholder="SELECT COUNT(*) as value FROM orders WHERE created_at > NOW() - INTERVAL '1 hour'"
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">指标字段 *</label>
              <input
                type="text"
                value={formData.metricField || ''}
                onChange={(e) => setFormData({ ...formData, metricField: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="value"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">比较操作符</label>
              <select
                value={formData.comparison}
                onChange={(e) => setFormData({ ...formData, comparison: e.target.value as any })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                {COMPARISON_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label} ({opt.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">阈值</label>
              <input
                type="number"
                value={formData.thresholdValue || 0}
                onChange={(e) => setFormData({ ...formData, thresholdValue: parseFloat(e.target.value) })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">阈值单位</label>
              <select
                value={formData.thresholdUnit}
                onChange={(e) => setFormData({ ...formData, thresholdUnit: e.target.value as any })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              >
                <option value="absolute">绝对值</option>
                <option value="percentage">百分比</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">评估间隔 (分钟)</label>
              <input
                type="number"
                value={formData.evaluationInterval || 5}
                onChange={(e) => setFormData({ ...formData, evaluationInterval: parseInt(e.target.value) })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                min={1}
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">静默期 (分钟)</label>
              <input
                type="number"
                value={formData.silencePeriod || 30}
                onChange={(e) => setFormData({ ...formData, silencePeriod: parseInt(e.target.value) })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                min={0}
              />
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg p-4">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <input
                  type="checkbox"
                  id="anomalyDetection"
                  checked={formData.anomalyDetection}
                  onChange={(e) => setFormData({ ...formData, anomalyDetection: e.target.checked })}
                  className="rounded text-blue-600 focus:ring-blue-500"
                />
                <label htmlFor="anomalyDetection" className="font-medium text-gray-700">
                  启用智能异常检测
                </label>
              </div>
            </div>

            {formData.anomalyDetection && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">历史窗口大小</label>
                  <input
                    type="number"
                    value={formData.anomalyWindowSize || 24}
                    onChange={(e) => setFormData({ ...formData, anomalyWindowSize: parseInt(e.target.value) })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">敏感度 (标准差倍数)</label>
                  <input
                    type="number"
                    step="0.1"
                    value={formData.anomalySensitivity || 2.0}
                    onChange={(e) => setFormData({ ...formData, anomalySensitivity: parseFloat(e.target.value) })}
                    className="w-full px-4 py-2 border border-gray-300 rounded-lg"
                  />
                </div>
              </div>
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-2">通知渠道</label>

            {formData.notificationChannels && formData.notificationChannels.length > 0 && (
              <div className="space-y-2 mb-4">
                {formData.notificationChannels.map((ch, idx) => (
                  <div key={idx} className="flex items-center justify-between bg-gray-50 px-4 py-2 rounded-lg">
                    <span className="text-sm">
                      {ch.type === 'email' ? '📧 邮件' : ch.type === 'webhook' ? '🔗 Webhook' : ch.type === 'dingtalk' ? '🔔 钉钉' : '💬 企业微信'}
                      : {ch.type === 'email' ? ch.config?.to : ch.config?.url || ch.config?.webhookUrl}
                    </span>
                    <button
                      onClick={() => removeChannel(idx)}
                      className="text-red-500 hover:text-red-700"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex gap-2">
              <select
                value={channelType}
                onChange={(e) => setChannelType(e.target.value as any)}
                className="px-3 py-2 border border-gray-300 rounded-lg"
              >
                <option value="email">邮件</option>
                <option value="webhook">Webhook</option>
                <option value="dingtalk">钉钉机器人</option>
                <option value="wechat_robot">企业微信</option>
              </select>
              <input
                type="text"
                placeholder={channelType === 'email' ? '收件邮箱' : 'Webhook URL'}
                value={channelType === 'email' ? channelConfig.email : channelConfig.webhook}
                onChange={(e) => setChannelConfig({
                  ...channelConfig,
                  [channelType === 'email' ? 'email' : 'webhook']: e.target.value
                })}
                className="flex-1 px-3 py-2 border border-gray-300 rounded-lg"
              />
              <button
                onClick={addChannel}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
              >
                添加
              </button>
            </div>
          </div>
        </div>

        <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 text-gray-600 hover:text-gray-900"
          >
            取消
          </button>
          <button
            onClick={handleSubmit}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            {rule ? '更新' : '创建'}
          </button>
        </div>
      </div>
    </div>
  );
};

interface EventModalProps {
  event: AlertEvent;
  onClose: () => void;
  onAcknowledge: () => void;
  onResolve: () => void;
}

const EventDetailModal: React.FC<EventModalProps> = ({ event, onClose, onAcknowledge, onResolve }) => {
  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-lg">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-bold text-gray-900">告警详情</h3>
        </div>

        <div className="p-6 space-y-4">
          <div className="flex items-center gap-3">
            {event.status === 'firing' ? (
              <div className="w-12 h-12 bg-red-100 rounded-full flex items-center justify-center">
                <BellRing className="w-6 h-6 text-red-600" />
              </div>
            ) : (
              <div className="w-12 h-12 bg-green-100 rounded-full flex items-center justify-center">
                <CheckCircle className="w-6 h-6 text-green-600" />
              </div>
            )}
            <div>
              <h4 className="font-semibold">{event.alertRule?.name}</h4>
              <span className={`px-2 py-0.5 text-xs rounded-full ${event.status === 'firing' ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                {event.status === 'firing' ? '触发中' : event.status === 'acknowledged' ? '已确认' : '已解决'}
              </span>
            </div>
          </div>

          <div className="bg-gray-50 rounded-lg p-4 space-y-3">
            <div className="flex justify-between">
              <span className="text-gray-500">当前值</span>
              <span className="font-semibold text-red-600">{event.triggerValue}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">阈值</span>
              <span className="font-semibold">{event.thresholdValue}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">触发时间</span>
              <span>{new Date(event.triggeredAt).toLocaleString('zh-CN')}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-gray-500">通知状态</span>
              <span>{event.notificationStatus === 'sent' ? '已发送' : event.notificationStatus === 'failed' ? '发送失败' : '等待中'}</span>
            </div>
          </div>

          {event.metricContext && Object.keys(event.metricContext).length > 0 && (
            <div>
              <h5 className="font-medium text-gray-700 mb-2">智能检测上下文</h5>
              <div className="bg-purple-50 rounded-lg p-4 text-sm text-purple-800">
                <pre>{JSON.stringify(event.metricContext, null, 2)}</pre>
              </div>
            </div>
          )}

          {event.dimensionValues && Object.keys(event.dimensionValues).length > 0 && (
            <div>
              <h5 className="font-medium text-gray-700 mb-2">维度信息</h5>
              <div className="bg-blue-50 rounded-lg p-4 text-sm text-blue-800">
                <pre>{JSON.stringify(event.dimensionValues, null, 2)}</pre>
              </div>
            </div>
          )}
        </div>

        <div className="p-6 border-t border-gray-200 flex justify-end gap-3">
          {event.status === 'firing' && (
            <>
              <button
                onClick={onAcknowledge}
                className="px-4 py-2 bg-yellow-100 text-yellow-700 rounded-lg hover:bg-yellow-200"
              >
                确认
              </button>
              <button
                onClick={onResolve}
                className="px-4 py-2 bg-green-100 text-green-700 rounded-lg hover:bg-green-200"
              >
                标记解决
              </button>
            </>
          )}
          <button
            onClick={onClose}
            className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
          >
            关闭
          </button>
        </div>
      </div>
    </div>
  );
};

export default AlertsPage;
