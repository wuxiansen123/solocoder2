import axios, { AxiosInstance, InternalAxiosRequestConfig } from 'axios';
import toast from 'react-hot-toast';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api';

let accessToken: string | null = null;
let refreshToken: string | null = null;

export const setTokens = (access: string, refresh: string) => {
  accessToken = access;
  refreshToken = refresh;
  localStorage.setItem('accessToken', access);
  localStorage.setItem('refreshToken', refresh);
};

export const clearTokens = () => {
  accessToken = null;
  refreshToken = null;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

export const getAccessToken = () => accessToken || localStorage.getItem('accessToken');
export const getRefreshToken = () => refreshToken || localStorage.getItem('refreshToken');

const initTokens = () => {
  accessToken = localStorage.getItem('accessToken');
  refreshToken = localStorage.getItem('refreshToken');
};

initTokens();

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    const token = getAccessToken();
    if (token && config.headers) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

let isRefreshing = false;
let refreshSubscribers: Array<(token: string) => void> = [];

const onTokenRefreshed = (token: string) => {
  refreshSubscribers.forEach((callback) => callback(token));
  refreshSubscribers = [];
};

const addRefreshSubscriber = (callback: (token: string) => void) => {
  refreshSubscribers.push(callback);
};

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && error.response?.data?.code === 'TOKEN_EXPIRED') {
      if (!isRefreshing) {
        isRefreshing = true;
        const refresh = getRefreshToken();

        try {
          const response = await axios.post(`${API_BASE_URL}/auth/refresh`, {
            refreshToken: refresh,
          });

          const { accessToken: newAccess, refreshToken: newRefresh } = response.data;
          setTokens(newAccess, newRefresh);
          onTokenRefreshed(newAccess);

          originalRequest.headers.Authorization = `Bearer ${newAccess}`;
          return api(originalRequest);
        } catch (refreshError) {
          clearTokens();
          window.location.href = '/login';
          return Promise.reject(refreshError);
        } finally {
          isRefreshing = false;
        }
      }

      return new Promise((resolve) => {
        addRefreshSubscriber((token: string) => {
          originalRequest.headers.Authorization = `Bearer ${token}`;
          resolve(api(originalRequest));
        });
      });
    }

    if (error.response?.status === 401 && !originalRequest._retry) {
      clearTokens();
      if (!window.location.pathname.includes('/login')) {
        window.location.href = '/login';
      }
    }

    if (error.response?.data?.error) {
      toast.error(error.response.data.error);
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  login: (email: string, password: string) =>
    api.post('/auth/login', { email, password }),

  register: (email: string, password: string, name: string) =>
    api.post('/auth/register', { email, password, name }),

  refresh: (refreshToken: string) =>
    api.post('/auth/refresh', { refreshToken }),

  logout: (refreshToken: string) =>
    api.post('/auth/logout', { refreshToken }),

  getMe: () => api.get('/auth/me'),
};

export const dataSourceApi = {
  getAll: () => api.get('/data-sources'),

  getById: (id: string) => api.get(`/data-sources/${id}`),

  create: (data: unknown) => api.post('/data-sources', data),

  update: (id: string, data: unknown) => api.put(`/data-sources/${id}`, data),

  delete: (id: string) => api.delete(`/data-sources/${id}`),

  testConnection: (id: string) => api.post(`/data-sources/${id}/test`),

  testConnectionConfig: (config: unknown) => api.post('/data-sources/test-connection', config),

  executeQuery: (id: string, sql: string, limit = 100, variables: Record<string, unknown> = {}) =>
    api.post(`/data-sources/${id}/query`, { sql, limit, variables }),

  getTemplates: (id: string) => api.get(`/data-sources/${id}/templates`),

  createTemplate: (id: string, data: unknown) => api.post(`/data-sources/${id}/templates`, data),
};

export const dashboardApi = {
  getAll: () => api.get('/dashboards'),

  getById: (id: string) => api.get(`/dashboards/${id}`),

  create: (data: unknown) => api.post('/dashboards', data),

  update: (id: string, data: unknown) => api.put(`/dashboards/${id}`, data),

  delete: (id: string) => api.delete(`/dashboards/${id}`),

  createChart: (dashboardId: string, data: unknown) =>
    api.post(`/dashboards/${dashboardId}/charts`, data),

  updateChart: (chartId: string, data: unknown) =>
    api.put(`/dashboards/charts/${chartId}`, data),

  deleteChart: (chartId: string) => api.delete(`/dashboards/charts/${chartId}`),

  getChartData: (chartId: string, linkFilterValues = {}) =>
    api.post(`/dashboards/charts/${chartId}/data`, { linkFilterValues }),

  getAllChartsData: (dashboardId: string, linkFilters = {}) =>
    api.post(`/dashboards/${dashboardId}/data`, { linkFilters }),
};

export const shareApi = {
  create: (dashboardId: string, options: unknown) =>
    api.post(`/shares/dashboard/${dashboardId}`, options),

  getDashboardShares: (dashboardId: string) =>
    api.get(`/shares/dashboard/${dashboardId}`),

  revoke: (shareId: string) => api.delete(`/shares/${shareId}`),

  access: (shareToken: string, password?: string) =>
    api.post(`/shares/access/${shareToken}`, { password }),

  setPermission: (dashboardId: string, userId: string, permissionLevel: string) =>
    api.post(`/shares/permissions/${dashboardId}`, { userId, permissionLevel }),

  removePermission: (dashboardId: string, userId: string) =>
    api.delete(`/shares/permissions/${dashboardId}/${userId}`),

  getPermissions: (dashboardId: string) =>
    api.get(`/shares/permissions/${dashboardId}`),
};

export default api;
