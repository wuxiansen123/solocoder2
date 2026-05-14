import api from './index';

export interface ChartAnnotation {
  id: string;
  chartId: string;
  type: 'event' | 'annotation' | 'milestone';
  label: string;
  description?: string;
  annotationTime: string;
  xValue?: string;
  yValue?: number;
  color: string;
  icon?: string;
  isPublic: boolean;
  createdBy: string;
  createdAt: string;
}

export interface AdhocQueryHistory {
  id: string;
  userId: string;
  dataSourceId: string;
  dashboardId?: string;
  sqlQuery: string;
  resultPreview?: any[];
  executionTimeMs?: number;
  rowCount?: number;
  isSaved: boolean;
  savedName?: string;
  createdAt: string;
}

export const ANNOTATION_TYPES = [
  { value: 'event', label: '事件', color: '#ef4444' },
  { value: 'annotation', label: '注释', color: '#3b82f6' },
  { value: 'milestone', label: '里程碑', color: '#22c55e' },
];

export const analyticsApi = {
  getAnnotations: (params: { chartId: string; startTime?: string; endTime?: string; type?: string }) =>
    api.get('/api/analytics/annotations', { params }),

  createAnnotation: (data: Partial<ChartAnnotation>) =>
    api.post('/api/analytics/annotations', data),

  updateAnnotation: (id: string, data: Partial<ChartAnnotation>) =>
    api.put(`/api/analytics/annotations/${id}`, data),

  deleteAnnotation: (id: string) => api.delete(`/api/analytics/annotations/${id}`),

  executeAdhocQuery: (data: { dataSourceId: string; sqlQuery: string; dashboardId?: string }) =>
    api.post('/api/analytics/adhoc-query', data),

  getAdhocHistory: (params?: { page?: number; pageSize?: number; dataSourceId?: string; dashboardId?: string }) =>
    api.get('/api/analytics/adhoc-history', { params }),

  saveAdhocQuery: (id: string, name: string) =>
    api.patch(`/api/analytics/adhoc-history/${id}/save`, { name }),
};
