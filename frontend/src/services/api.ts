import axios from 'axios';

const api = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  
  const tenantId = localStorage.getItem('tenantId');
  if (tenantId) {
    config.headers['X-Tenant-Id'] = tenantId;
  }
  
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      window.location.href = '/login';
    }
    return Promise.reject(error);
  }
);

export interface ApiResponse<T = any> {
  code: number;
  message: string;
  data: T;
}

export const authApi = {
  login: (username: string, password: string) =>
    api.post<ApiResponse<{ token: string; user: any }>>('/auth/login', { username, password }),
};

export const taskApi = {
  list: (params?: any) => api.get<ApiResponse>('/tasks', { params }),
  get: (id: number) => api.get<ApiResponse>(`/tasks/${id}`),
  create: (data: any) => api.post<ApiResponse>('/tasks', data),
  update: (id: number, data: any) => api.put<ApiResponse>(`/tasks/${id}`, data),
  delete: (id: number) => api.delete<ApiResponse>(`/tasks/${id}`),
  trigger: (id: number) => api.post<ApiResponse>(`/tasks/${id}/trigger`),
  instances: (params?: any) => api.get<ApiResponse>('/tasks/instances', { params }),
};

export const workflowApi = {
  list: (params?: any) => api.get<ApiResponse>('/workflows', { params }),
  get: (id: number) => api.get<ApiResponse>(`/workflows/${id}`),
  create: (data: any) => api.post<ApiResponse>('/workflows', data),
  trigger: (id: number, context?: any) => api.post<ApiResponse>(`/workflows/${id}/trigger`, { context }),
  publish: (id: number) => api.post<ApiResponse>(`/workflows/${id}/publish`),
  addNode: (id: number, data: any) => api.post<ApiResponse>(`/workflows/${id}/nodes`, data),
  addEdge: (id: number, data: any) => api.post<ApiResponse>(`/workflows/${id}/edges`, data),
  instances: (params?: any) => api.get<ApiResponse>('/workflows/instances', { params }),
  getInstance: (id: number) => api.get<ApiResponse>(`/workflows/instances/${id}`),
};

export const workerApi = {
  list: (params?: any) => api.get<ApiResponse>('/workers', { params }),
  get: (id: number) => api.get<ApiResponse>(`/workers/${id}`),
};

export const alertApi = {
  dashboard: () => api.get<ApiResponse>('/alerts/dashboard'),
  listRules: () => api.get<ApiResponse>('/alerts/rules'),
  createRule: (data: any) => api.post<ApiResponse>('/alerts/rules', data),
  updateRule: (id: number, data: any) => api.put<ApiResponse>(`/alerts/rules/${id}`, data),
  deleteRule: (id: number) => api.delete<ApiResponse>(`/alerts/rules/${id}`),
  listHistory: (params?: any) => api.get<ApiResponse>('/alerts/history', { params }),
  acknowledge: (id: number) => api.post<ApiResponse>(`/alerts/history/${id}/acknowledge`),
};

export const tenantApi = {
  list: () => api.get<ApiResponse>('/tenants'),
  get: (id: number) => api.get<ApiResponse>(`/tenants/${id}`),
  create: (data: any) => api.post<ApiResponse>('/tenants', data),
  getStats: (id: number) => api.get<ApiResponse>(`/tenants/${id}/stats`),
  updateQuota: (id: number, data: any) => api.put<ApiResponse>(`/tenants/${id}/quotas`, data),
};

export const calendarApi = {
  getEvents: (params?: any) => api.get<ApiResponse>('/calendar/events', { params }),
  listBlackouts: () => api.get<ApiResponse>('/calendar/blackouts'),
  createBlackout: (data: any) => api.post<ApiResponse>('/calendar/blackouts', data),
  updateBlackout: (id: number, data: any) => api.put<ApiResponse>(`/calendar/blackouts/${id}`, data),
  deleteBlackout: (id: number) => api.delete<ApiResponse>(`/calendar/blackouts/${id}`),
};

export const deadLetterApi = {
  list: (params?: any) => api.get<ApiResponse>('/dead-letter', { params }),
  retry: (id: number) => api.post<ApiResponse>(`/dead-letter/${id}/retry`),
  ignore: (id: number) => api.post<ApiResponse>(`/dead-letter/${id}/ignore`),
};

export const versionApi = {
  list: (taskId: number) => api.get<ApiResponse>(`/tasks/${taskId}/versions`),
  create: (taskId: number, data: any) => api.post<ApiResponse>(`/tasks/${taskId}/versions`, data),
  release: (taskId: number, versionId: number) => api.post<ApiResponse>(`/tasks/${taskId}/versions/${versionId}/release`),
  archive: (taskId: number, versionId: number) => api.delete<ApiResponse>(`/tasks/${taskId}/versions/${versionId}/archive`),
  compare: (taskId: number, v1: number, v2: number) => api.get<ApiResponse>(`/tasks/${taskId}/versions/compare`, { params: { v1, v2 } }),
  createCanary: (taskId: number, data: any) => api.post<ApiResponse>(`/tasks/${taskId}/canary`, data),
  getCanaryStatus: (taskId: number) => api.get<ApiResponse>(`/tasks/${taskId}/canary/status`),
  updateCanaryWeight: (configId: number, weight: number) => api.put<ApiResponse>(`/tasks/canary/${configId}/weight`, { weight_percent: weight }),
  rollbackCanary: (configId: number) => api.post<ApiResponse>(`/tasks/canary/${configId}/rollback`),
};

export default api;
