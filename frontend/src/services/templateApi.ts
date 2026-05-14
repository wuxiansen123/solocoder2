import api from './index';

export interface DashboardTemplate {
  id: string;
  name: string;
  description?: string;
  category: string;
  icon?: string;
  previewImageUrl?: string;
  templateData: Record<string, any>;
  version: string;
  isPreset: boolean;
  isPublic: boolean;
  usageCount: number;
  rating: number;
  createdBy?: string;
  createdAt: string;
}

export const TEMPLATE_CATEGORIES = [
  { id: 'business', name: '业务总览', icon: '📊' },
  { id: 'operations', name: '运营数据', icon: '📈' },
  { id: 'system', name: '系统监控', icon: '🖥️' },
  { id: 'user_behavior', name: '用户行为', icon: '👥' },
  { id: 'finance', name: '财务报表', icon: '💰' },
  { id: 'marketing', name: '营销效果', icon: '🎯' },
  { id: 'sales', name: '销售分析', icon: '🛒' },
  { id: 'general', name: '综合仪表盘', icon: '📋' },
];

export const templateApi = {
  getCategories: () => api.get('/api/templates/categories'),

  getTemplates: (params?: { page?: number; pageSize?: number; category?: string; isPreset?: boolean; isPublic?: boolean }) =>
    api.get('/api/templates', { params }),

  getTemplate: (id: string) => api.get(`/api/templates/${id}`),

  createTemplate: (data: Partial<DashboardTemplate>) => api.post('/api/templates', data),

  updateTemplate: (id: string, data: Partial<DashboardTemplate>) =>
    api.put(`/api/templates/${id}`, data),

  deleteTemplate: (id: string) => api.delete(`/api/templates/${id}`),

  exportDashboard: (dashboardId: string, data?: { name?: string; description?: string; category?: string; includeCharts?: boolean }) =>
    api.post(`/api/templates/export/${dashboardId}`, data),

  importTemplate: (templateId: string, data?: { name?: string; dataSourceMappings?: Record<string, string>; syncEnabled?: boolean }) =>
    api.post(`/api/templates/import/${templateId}`, data),
};
