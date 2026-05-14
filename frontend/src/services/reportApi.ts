import api from './index';

export interface ReportSubscription {
  id: string;
  name: string;
  dashboardId: string;
  chartIds?: string[];
  cronExpression: string;
  timezone: string;
  recipients: string[];
  reportType: 'pdf' | 'png' | 'html';
  templateConfig?: Record<string, any>;
  coverTitle?: string;
  watermarkText?: string;
  includeChartTitles: boolean;
  isEnabled: boolean;
  lastRunAt?: string;
  lastRunStatus: 'pending' | 'success' | 'failed' | 'running';
  createdAt: string;
  dashboard?: { id: string; name: string };
}

export interface ReportHistory {
  id: string;
  subscriptionId?: string;
  dashboardId: string;
  reportType: string;
  filePath: string;
  fileSize: number;
  status: string;
  generatedBy?: string;
  expiresAt: string;
  downloadedCount: number;
  createdAt: string;
  subscription?: ReportSubscription;
  dashboard?: { id: string; name: string };
}

export const CRON_PRESETS = [
  { label: '每天 9:00', value: '0 9 * * *' },
  { label: '每天 18:00', value: '0 18 * * *' },
  { label: '每周一 9:00', value: '0 9 * * 1' },
  { label: '每周五 18:00', value: '0 18 * * 5' },
  { label: '每月1号 9:00', value: '0 9 1 * *' },
  { label: '每小时', value: '0 * * * *' },
];

export const reportApi = {
  getSubscriptions: (params?: { page?: number; pageSize?: number; dashboardId?: string; isEnabled?: boolean }) =>
    api.get('/api/reports/subscriptions', { params }),

  getSubscription: (id: string) => api.get(`/api/reports/subscriptions/${id}`),

  createSubscription: (data: Partial<ReportSubscription>) =>
    api.post('/api/reports/subscriptions', data),

  updateSubscription: (id: string, data: Partial<ReportSubscription>) =>
    api.put(`/api/reports/subscriptions/${id}`, data),

  deleteSubscription: (id: string) => api.delete(`/api/reports/subscriptions/${id}`),

  executeSubscription: (id: string) => api.post(`/api/reports/subscriptions/${id}/execute`),

  getHistory: (params?: { page?: number; pageSize?: number; subscriptionId?: string; dashboardId?: string }) =>
    api.get('/api/reports/history', { params }),

  downloadReport: (id: string) => `${api.defaults.baseURL}/api/reports/history/${id}/download`,

  exportNow: (dashboardId: string, data: { format?: string; chartId?: string }) =>
    api.post(`/api/reports/export/${dashboardId}`, data),
};
