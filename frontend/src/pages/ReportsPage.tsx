import React, { useState, useEffect } from 'react';
import {
  FileText, Download, Calendar, Clock, Play, Pause, Plus,
  Edit, Trash2, RefreshCw, ChevronRight, Settings, LogOut, User
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { reportApi, ReportSubscription, ReportHistory, CRON_PRESETS } from '../services/reportApi';
import { dashboardApi } from '../services/api';
import toast from 'react-hot-toast';

const ReportsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const [activeTab, setActiveTab] = useState<'subscriptions' | 'history'>('subscriptions');
  const [subscriptions, setSubscriptions] = useState<ReportSubscription[]>([]);
  const [history, setHistory] = useState<ReportHistory[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [showSubModal, setShowSubModal] = useState(false);
  const [editingSub, setEditingSub] = useState<ReportSubscription | null>(null);
  const [dashboards, setDashboards] = useState<{ id: string; title: string }[]>([]);

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [subsRes, histRes, dashRes] = await Promise.all([
        reportApi.getSubscriptions({ pageSize: 100 }),
        reportApi.getHistory({ pageSize: 50 }),
        dashboardApi.getAll(),
      ]);
      setSubscriptions(subsRes.data.items || []);
      setHistory(histRes.data.items || []);
      setDashboards(dashRes.data || []);
    } catch {
      toast.error('加载数据失败');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleDelete = async (sub: ReportSubscription) => {
    if (!confirm(`确定要删除订阅 "${sub.name}" 吗？`)) return;
    try {
      await reportApi.deleteSubscription(sub.id);
      toast.success('订阅已删除');
      loadData();
    } catch {
      toast.error('删除失败');
    }
  };

  const handleExecute = async (sub: ReportSubscription) => {
    try {
      await reportApi.executeSubscription(sub.id);
      toast.success('报告生成中...');
      setTimeout(loadData, 2000);
    } catch {
      toast.error('执行失败');
    }
  };

  const handleDownload = (report: ReportHistory) => {
    const isExpired = new Date() > new Date(report.expiresAt);
    if (isExpired) {
      toast.error('报告已过期');
      return;
    }
    window.open(reportApi.downloadReport(report.id), '_blank');
  };

  const statusBadge = (status: string) => {
    const styles: Record<string, string> = {
      success: 'bg-green-100 text-green-800',
      failed: 'bg-red-100 text-red-800',
      running: 'bg-blue-100 text-blue-800',
      pending: 'bg-gray-100 text-gray-800',
    };
    return styles[status] || 'bg-gray-100 text-gray-800';
  };

  const formatFileSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="min-h-screen bg-gray-50">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex justify-between items-center h-16">
            <div className="flex items-center gap-3">
              <FileText className="w-8 h-8 text-green-600" />
              <h1 className="text-xl font-bold text-gray-900">报告管理</h1>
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
        <div className="bg-white rounded-xl border border-gray-200">
          <div className="flex border-b border-gray-200">
            <button
              onClick={() => setActiveTab('subscriptions')}
              className={`px-6 py-4 font-medium transition ${activeTab === 'subscriptions' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              定时订阅 ({subscriptions.length})
            </button>
            <button
              onClick={() => setActiveTab('history')}
              className={`px-6 py-4 font-medium transition ${activeTab === 'history' ? 'text-blue-600 border-b-2 border-blue-600' : 'text-gray-500 hover:text-gray-700'}`}
            >
              历史报告 ({history.length})
            </button>
          </div>

          <div className="p-6">
            {activeTab === 'subscriptions' ? (
              <>
                <div className="flex justify-between items-center mb-4">
                  <h3 className="text-lg font-semibold">定时报告订阅</h3>
                  <button
                    onClick={() => { setEditingSub(null); setShowSubModal(true); }}
                    className="flex items-center gap-2 px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700 transition"
                  >
                    <Plus className="w-5 h-5" />
                    新建订阅
                  </button>
                </div>

                {subscriptions.length === 0 ? (
                  <div className="text-center py-12">
                    <Calendar className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500 mb-4">还没有创建任何报告订阅</p>
                    <button
                      onClick={() => { setEditingSub(null); setShowSubModal(true); }}
                      className="text-green-600 hover:text-green-700 font-medium"
                    >
                      创建第一个订阅
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {subscriptions.map((sub) => (
                      <div key={sub.id} className="border border-gray-200 rounded-lg p-4 hover:border-green-300 transition">
                        <div className="flex items-start justify-between">
                          <div className="flex items-start gap-3">
                            {sub.isEnabled ? (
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
                                <h4 className="font-semibold text-gray-900">{sub.name}</h4>
                                <span className={`px-2 py-0.5 text-xs rounded-full ${sub.isEnabled ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-600'}`}>
                                  {sub.isEnabled ? '运行中' : '已暂停'}
                                </span>
                              </div>
                              <p className="text-sm text-gray-500 mt-1">
                                Cron: <code className="bg-gray-100 px-1 rounded">{sub.cronExpression}</code>
                              </p>
                              <div className="flex items-center gap-4 mt-2 text-xs text-gray-400">
                                <span>报告类型: {sub.reportType.toUpperCase()}</span>
                                <span>收件人: {sub.recipients?.length || 0}人</span>
                                {sub.lastRunAt && (
                                  <span>上次执行: {new Date(sub.lastRunAt).toLocaleString()}</span>
                                )}
                              </div>
                              {sub.lastRunStatus && (
                                <span className={`inline-block mt-2 px-2 py-0.5 text-xs rounded-full ${statusBadge(sub.lastRunStatus)}`}>
                                  {sub.lastRunStatus === 'success' ? '成功' : sub.lastRunStatus === 'failed' ? '失败' : sub.lastRunStatus === 'running' ? '进行中' : '等待'}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => handleExecute(sub)}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              title="立即执行"
                            >
                              <RefreshCw className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => { setEditingSub(sub); setShowSubModal(true); }}
                              className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition"
                              title="编辑"
                            >
                              <Edit className="w-5 h-5" />
                            </button>
                            <button
                              onClick={() => handleDelete(sub)}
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
                <h3 className="text-lg font-semibold mb-4">历史报告</h3>

                {history.length === 0 ? (
                  <div className="text-center py-12">
                    <FileText className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                    <p className="text-gray-500">暂无历史报告</p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {history.map((report) => {
                      const isExpired = new Date() > new Date(report.expiresAt);
                      return (
                        <div key={report.id} className="border border-gray-200 rounded-lg p-4 hover:border-green-300 transition">
                          <div className="flex items-center justify-between">
                            <div className="flex items-center gap-3">
                              <div className="w-10 h-10 bg-green-100 rounded-lg flex items-center justify-center">
                                <FileText className="w-5 h-5 text-green-600" />
                              </div>
                              <div>
                                <h4 className="font-medium text-gray-900">
                                  {report.dashboard?.name || report.subscription?.name || '报告'}
                                </h4>
                                <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                                  <span>类型: {report.reportType.toUpperCase()}</span>
                                  <span>大小: {formatFileSize(report.fileSize || 0)}</span>
                                  <span>下载: {report.downloadedCount}次</span>
                                </div>
                                <div className="flex items-center gap-4 mt-1 text-xs text-gray-400">
                                  <span>生成时间: {new Date(report.createdAt).toLocaleString()}</span>
                                  <span className={isExpired ? 'text-red-400' : ''}>
                                    {isExpired ? '已过期' : `过期时间: ${new Date(report.expiresAt).toLocaleString()}`}
                                  </span>
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-2">
                              <button
                                onClick={() => handleDownload(report)}
                                disabled={isExpired}
                                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm transition ${isExpired ? 'bg-gray-100 text-gray-400 cursor-not-allowed' : 'bg-green-100 text-green-700 hover:bg-green-200'}`}
                              >
                                <Download className="w-4 h-4" />
                                下载
                              </button>
                              <ChevronRight className="w-5 h-5 text-gray-400" />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </main>

      {showSubModal && (
        <SubscriptionModal
          subscription={editingSub}
          dashboards={dashboards}
          onClose={() => setShowSubModal(false)}
          onSuccess={() => { setShowSubModal(false); loadData(); }}
        />
      )}
    </div>
  );
};

interface SubModalProps {
  subscription: ReportSubscription | null;
  dashboards: { id: string; title: string }[];
  onClose: () => void;
  onSuccess: () => void;
}

const SubscriptionModal: React.FC<SubModalProps> = ({ subscription, dashboards, onClose, onSuccess }) => {
  const [formData, setFormData] = useState<Partial<ReportSubscription>>({
    name: '',
    dashboardId: '',
    cronExpression: '0 9 * * *',
    timezone: 'Asia/Shanghai',
    recipients: [],
    reportType: 'pdf',
    coverTitle: '',
    watermarkText: '',
    includeChartTitles: true,
    isEnabled: true,
    ...subscription,
  });
  const [recipientEmail, setRecipientEmail] = useState('');

  const handleSubmit = async () => {
    if (!formData.name || !formData.dashboardId) {
      toast.error('请填写必填字段');
      return;
    }

    try {
      if (subscription) {
        await reportApi.updateSubscription(subscription.id, formData);
        toast.success('订阅已更新');
      } else {
        await reportApi.createSubscription(formData);
        toast.success('订阅已创建');
      }
      onSuccess();
    } catch {
      toast.error('保存失败');
    }
  };

  const addRecipient = () => {
    if (!recipientEmail) return;
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(recipientEmail)) {
      toast.error('请输入有效的邮箱');
      return;
    }
    if (!formData.recipients?.includes(recipientEmail)) {
      setFormData({ ...formData, recipients: [...(formData.recipients || []), recipientEmail] });
      setRecipientEmail('');
    }
  };

  const removeRecipient = (email: string) => {
    setFormData({ ...formData, recipients: formData.recipients?.filter((r) => r !== email) });
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-xl w-full max-w-2xl max-h-[90vh] overflow-y-auto">
        <div className="p-6 border-b border-gray-200">
          <h3 className="text-lg font-bold text-gray-900">
            {subscription ? '编辑报告订阅' : '新建报告订阅'}
          </h3>
        </div>

        <div className="p-6 space-y-6">
          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">订阅名称 *</label>
            <input
              type="text"
              value={formData.name || ''}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              placeholder="例如：每日业务数据报告"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">看板 *</label>
            <select
              value={formData.dashboardId || ''}
              onChange={(e) => setFormData({ ...formData, dashboardId: e.target.value })}
              className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
            >
              <option value="">请选择看板</option>
              {dashboards.map((d) => (
                <option key={d.id} value={d.id}>{d.title}</option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">报告类型</label>
              <select
                value={formData.reportType}
                onChange={(e) => setFormData({ ...formData, reportType: e.target.value as any })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              >
                <option value="pdf">PDF</option>
                <option value="png">PNG 图片</option>
              </select>
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">时区</label>
              <select
                value={formData.timezone}
                onChange={(e) => setFormData({ ...formData, timezone: e.target.value })}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
              >
                <option value="Asia/Shanghai">中国 (UTC+8)</option>
                <option value="UTC">UTC</option>
                <option value="America/New_York">美国东部 (UTC-5)</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">执行计划 (Cron 表达式)</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={formData.cronExpression || ''}
                onChange={(e) => setFormData({ ...formData, cronExpression: e.target.value })}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent font-mono"
                placeholder="0 9 * * *"
              />
            </div>
            <div className="flex flex-wrap gap-2 mt-2">
              {CRON_PRESETS.map((preset) => (
                <button
                  key={preset.value}
                  type="button"
                  onClick={() => setFormData({ ...formData, cronExpression: preset.value })}
                  className="px-3 py-1 text-xs bg-gray-100 text-gray-600 rounded hover:bg-gray-200"
                >
                  {preset.label}
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-1">
              格式：分 时 日 月 周 | 示例：0 9 * * * 表示每天9点执行
            </p>
          </div>

          <div>
            <label className="block text-sm font-medium text-gray-700 mb-1">收件人</label>
            <div className="flex gap-2 mb-2">
              <input
                type="email"
                value={recipientEmail}
                onChange={(e) => setRecipientEmail(e.target.value)}
                onKeyPress={(e) => e.key === 'Enter' && addRecipient()}
                className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-green-500 focus:border-transparent"
                placeholder="输入邮箱地址"
              />
              <button
                type="button"
                onClick={addRecipient}
                className="px-4 py-2 bg-gray-100 text-gray-700 rounded-lg hover:bg-gray-200"
              >
                添加
              </button>
            </div>
            {formData.recipients && formData.recipients.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {formData.recipients.map((email, idx) => (
                  <span key={idx} className="inline-flex items-center gap-1 px-3 py-1 bg-green-100 text-green-700 rounded-full text-sm">
                    {email}
                    <button
                      type="button"
                      onClick={() => removeRecipient(email)}
                      className="text-green-500 hover:text-green-700"
                    >
                      ×
                    </button>
                  </span>
                ))}
              </div>
            )}
          </div>

          <div className="bg-gray-50 rounded-lg p-4 space-y-4">
            <h4 className="font-medium text-gray-700">报告模板配置</h4>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">封面标题</label>
              <input
                type="text"
                value={formData.coverTitle || ''}
                onChange={(e) => setFormData({ ...formData, coverTitle: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                placeholder="留空则使用订阅名称"
              />
            </div>
            <div>
              <label className="block text-sm font-medium text-gray-600 mb-1">水印文字</label>
              <input
                type="text"
                value={formData.watermarkText || ''}
                onChange={(e) => setFormData({ ...formData, watermarkText: e.target.value })}
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm"
                placeholder="例如：内部资料 请勿外传"
              />
            </div>
            <div className="flex items-center gap-2">
              <input
                type="checkbox"
                id="includeChartTitles"
                checked={formData.includeChartTitles}
                onChange={(e) => setFormData({ ...formData, includeChartTitles: e.target.checked })}
                className="rounded text-green-600 focus:ring-green-500"
              />
              <label htmlFor="includeChartTitles" className="text-sm text-gray-600">
                包含图表标题
              </label>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="isEnabled"
              checked={formData.isEnabled}
              onChange={(e) => setFormData({ ...formData, isEnabled: e.target.checked })}
              className="rounded text-green-600 focus:ring-green-500"
            />
            <label htmlFor="isEnabled" className="text-sm font-medium text-gray-700">
              立即启用
            </label>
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
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            {subscription ? '更新' : '创建'}
          </button>
        </div>
      </div>
    </div>
  );
};

export default ReportsPage;
