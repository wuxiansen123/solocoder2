import api from './index';

export interface AlertRule {
  id: string;
  name: string;
  description?: string;
  dataSourceId: string;
  chartId?: string;
  dashboardId?: string;
  sqlQuery: string;
  variableValues?: Record<string, any>;
  metricField: string;
  comparison: string;
  thresholdValue: number;
  thresholdUnit: 'absolute' | 'percentage';
  evaluationInterval: number;
  silencePeriod: number;
  notificationChannels: NotificationChannel[];
  isEnabled: boolean;
  anomalyDetection: boolean;
  anomalyWindowSize: number;
  anomalySensitivity: number;
  lastTriggeredAt?: string;
  lastEvaluatedAt?: string;
  createdAt: string;
  dashboard?: { id: string; name: string };
  chart?: { id: string; title: string };
}

export interface NotificationChannel {
  type: 'email' | 'webhook' | 'dingtalk' | 'wechat_robot';
  config: Record<string, any>;
}

export interface AlertEvent {
  id: string;
  alertRuleId: string;
  triggerValue: number;
  thresholdValue: number;
  comparison: string;
  metricContext?: Record<string, any>;
  dimensionValues?: Record<string, any>;
  status: 'firing' | 'resolved' | 'acknowledged';
  acknowledgedBy?: string;
  acknowledgedAt?: string;
  resolvedAt?: string;
  notificationStatus: 'pending' | 'sent' | 'failed' | 'partially_failed';
  notificationError?: string;
  triggeredAt: string;
  alertRule?: { id: string; name: string };
}

export interface AlertStats {
  totalEvents: number;
  firingEvents: number;
  activeRules: number;
  period: string;
}

export const COMPARISON_OPTIONS = [
  { value: 'gt', label: '大于', symbol: '>' },
  { value: 'gte', label: '大于等于', symbol: '>=' },
  { value: 'lt', label: '小于', symbol: '<' },
  { value: 'lte', label: '小于等于', symbol: '<=' },
  { value: 'eq', label: '等于', symbol: '==' },
  { value: 'neq', label: '不等于', symbol: '!=' },
  { value: 'change_gt', label: '变化量大于', symbol: 'Δ >' },
  { value: 'change_lt', label: '变化量小于', symbol: 'Δ <' },
  { value: 'change_rate_gt', label: '变化率大于', symbol: '% >' },
  { value: 'change_rate_lt', label: '变化率小于', symbol: '% <' },
];

export const alertApi = {
  getRules: (params?: { page?: number; pageSize?: number; dashboardId?: string; isEnabled?: boolean }) =>
    api.get('/api/alerts/rules', { params }),

  getRule: (id: string) => api.get(`/api/alerts/rules/${id}`),

  createRule: (data: Partial<AlertRule>) => api.post('/api/alerts/rules', data),

  updateRule: (id: string, data: Partial<AlertRule>) => api.put(`/api/alerts/rules/${id}`, data),

  deleteRule: (id: string) => api.delete(`/api/alerts/rules/${id}`),

  toggleRule: (id: string, isEnabled: boolean) =>
    api.patch(`/api/alerts/rules/${id}/toggle`, { isEnabled }),

  getEvents: (params?: { page?: number; pageSize?: number; alertRuleId?: string; status?: string; startDate?: string; endDate?: string }) =>
    api.get('/api/alerts/events', { params }),

  getEvent: (id: string) => api.get(`/api/alerts/events/${id}`),

  acknowledgeEvent: (id: string) => api.patch(`/api/alerts/events/${id}/acknowledge`),

  resolveEvent: (id: string) => api.patch(`/api/alerts/events/${id}/resolve`),

  getStats: (params?: { period?: string }) => api.get('/api/alerts/stats', { params }),
};
