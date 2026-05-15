import axios from 'axios';

const API_BASE_URL = '/api/v1/portal';

const portalApi = axios.create({
  baseURL: API_BASE_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

portalApi.interceptors.request.use((config) => {
  const token = localStorage.getItem('portalToken');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

portalApi.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('portalToken');
      localStorage.removeItem('portalUser');
      window.location.href = '/portal/login';
    }
    return Promise.reject(error);
  }
);

export const portalAuthAPI = {
  sendVerificationCode: (email: string) =>
    portalApi.post('/auth/send-code', { email }),
  loginWithCode: (email: string, code: string) =>
    portalApi.post('/auth/login-code', { email, code }),
  getCurrentUser: () => portalApi.get('/auth/me'),
  logout: () => portalApi.post('/auth/logout'),
};

export const portalTicketAPI = {
  getTickets: (params?: any) => portalApi.get('/tickets', { params }),
  getTicket: (id: string) => portalApi.get(`/tickets/${id}`),
  createTicket: (data: any) => portalApi.post('/tickets', data),
  addReply: (ticketId: string, content: string) =>
    portalApi.post(`/tickets/${ticketId}/replies`, { content }),
};

export const portalKnowledgeAPI = {
  searchArticles: (query: string) =>
    portalApi.get('/knowledge/search', { params: { query } }),
  getArticle: (id: string) => portalApi.get(`/knowledge/${id}`),
  getCategories: () => portalApi.get('/knowledge/categories'),
};

export default portalApi;
