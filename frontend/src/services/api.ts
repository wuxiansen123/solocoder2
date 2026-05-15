import axios from 'axios';

const API_BASE_URL = '/api/v1';

const api = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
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

export const authAPI = {
  login: (username: string, password: string) =>
    api.post('/auth/login', { username, password }),
  getCurrentUser: () => api.get('/auth/me'),
};

export const ticketAPI = {
  getTickets: (params?: any) => api.get('/tickets', { params }),
  getTicket: (id: string) => api.get(`/tickets/${id}`),
  createTicket: (data: any) => api.post('/tickets', data),
  updateStatus: (id: string, status: string) =>
    api.put(`/tickets/${id}/status`, { status }),
  assignTicket: (id: string, assigneeId: string) =>
    api.put(`/tickets/${id}/assign`, { assigneeId }),
  addReply: (id: string, content: string, isInternal = false) =>
    api.post(`/tickets/${id}/replies`, { content, isInternal }),
};

export const knowledgeAPI = {
  searchArticles: (params?: any) => api.get('/knowledge/search', { params }),
  getArticle: (id: string) => api.get(`/knowledge/${id}`),
  getCategories: () => api.get('/knowledge/categories'),
  createArticle: (data: any) => api.post('/knowledge', data),
  updateArticle: (id: string, data: any) => api.put(`/knowledge/${id}`, data),
  submitFeedback: (id: string, isHelpful: boolean) =>
    api.post(`/knowledge/${id}/feedback`, { isHelpful }),
};

export const reportAPI = {
  getDashboardStats: () => api.get('/reports/dashboard'),
  getTicketTrend: (days?: number) =>
    api.get('/reports/ticket-trend', { params: { days } }),
  getAgentPerformance: (params?: any) =>
    api.get('/reports/agent-performance', { params }),
};

export const recommendationAPI = {
  getRecommendations: (ticketId: string) =>
    api.get(`/recommendations/ticket/${ticketId}`),
  acceptRecommendation: (recommendationId: string) =>
    api.put(`/recommendations/${recommendationId}/accept`),
  rejectRecommendation: (recommendationId: string) =>
    api.put(`/recommendations/${recommendationId}/reject`),
};

export const automationAPI = {
  getRules: (params?: any) => api.get('/automation', { params }),
  getRule: (id: string) => api.get(`/automation/${id}`),
  createRule: (data: any) => api.post('/automation', data),
  updateRule: (id: string, data: any) => api.put(`/automation/${id}`, data),
  deleteRule: (id: string) => api.delete(`/automation/${id}`),
  toggleRule: (id: string, isEnabled: boolean) =>
    api.put(`/automation/${id}/toggle`, { isEnabled }),
  getExecutionLogs: (params?: any) => api.get('/automation/logs', { params }),
};

export const qualityAPI = {
  getQualityReport: (params?: any) => api.get('/quality/report', { params }),
  getTicketQuality: (ticketId: string) =>
    api.get(`/quality/ticket/${ticketId}`),
};

export const batchAPI = {
  executeBatch: (data: any) => api.post('/tickets/batch', data),
};

export const customerAPI = {
  getCustomerInfo: (customerId: string) =>
    api.get(`/customers/${customerId}`),
  getCustomerTags: (customerId: string) =>
    api.get(`/customers/${customerId}/tags`),
  getCustomerTickets: (customerId: string, params?: any) =>
    api.get(`/customers/${customerId}/tickets`, { params }),
};

export default api;
