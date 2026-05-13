import axios, { AxiosInstance, InternalAxiosRequestConfig, AxiosResponse } from 'axios';
import type {
  User,
  Team,
  Board,
  Card,
  BoardColumn,
  Tag,
  Comment,
  Attachment,
  UserFilter,
  AuthResponse,
  ApiResponse,
  Priority,
  AutomationRule,
  RuleExecutionLog,
  AuditLog,
  SearchResultCard,
  TriggerType,
  RuleCondition,
  RuleAction,
} from '../types';

let accessToken: string | null = localStorage.getItem('accessToken');
let refreshToken: string | null = localStorage.getItem('refreshToken');

const api: AxiosInstance = axios.create({
  baseURL: '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

api.interceptors.request.use(
  (config: InternalAxiosRequestConfig) => {
    if (accessToken && config.headers) {
      config.headers.Authorization = `Bearer ${accessToken}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response: AxiosResponse) => response,
  async (error) => {
    const originalRequest = error.config;

    if (
      error.response?.status === 401 &&
      !originalRequest._retry &&
      refreshToken
    ) {
      originalRequest._retry = true;

      try {
        const response = await axios.post<ApiResponse<{ accessToken: string; refreshToken: string }>>('/api/auth/refresh-token', {
          refreshToken,
        });

        if (response.data.success && response.data.data) {
          accessToken = response.data.data.accessToken;
          refreshToken = response.data.data.refreshToken;

          localStorage.setItem('accessToken', accessToken);
          localStorage.setItem('refreshToken', refreshToken);

          if (originalRequest.headers) {
            originalRequest.headers.Authorization = `Bearer ${accessToken}`;
          }

          return api(originalRequest);
        }
      } catch (refreshError) {
        accessToken = null;
        refreshToken = null;
        localStorage.removeItem('accessToken');
        localStorage.removeItem('refreshToken');
        window.location.href = '/login';
      }
    }

    return Promise.reject(error);
  }
);

export const setAuthTokens = (newAccessToken: string, newRefreshToken: string) => {
  accessToken = newAccessToken;
  refreshToken = newRefreshToken;
  localStorage.setItem('accessToken', newAccessToken);
  localStorage.setItem('refreshToken', newRefreshToken);
};

export const clearAuthTokens = () => {
  accessToken = null;
  refreshToken = null;
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

export const getAccessToken = () => accessToken;

export const authApi = {
  register: (email: string, password: string, name: string) =>
    api.post<ApiResponse<{ user: User }>>('/auth/register', { email, password, name }),

  login: (email: string, password: string, rememberMe?: boolean) =>
    api.post<ApiResponse<AuthResponse>>('/auth/login', { email, password, rememberMe }),

  refreshToken: (token: string) =>
    api.post<ApiResponse<{ accessToken: string; refreshToken: string }>>('/auth/refresh-token', { refreshToken: token }),

  logout: (token: string) =>
    api.post('/auth/logout', { refreshToken: token }),

  getCurrentUser: () =>
    api.get<ApiResponse<{ user: User }>>('/auth/me'),
};

export const teamApi = {
  getTeams: () => api.get<ApiResponse<Team[]>>('/teams'),

  createTeam: (name: string, description?: string) =>
    api.post<ApiResponse<Team>>('/teams', { name, description }),

  getTeam: (teamId: string) =>
    api.get<ApiResponse<Team>>(`/teams/${teamId}`),

  updateTeam: (teamId: string, name: string, description?: string) =>
    api.put<ApiResponse<Team>>(`/teams/${teamId}`, { name, description }),

  deleteTeam: (teamId: string) =>
    api.delete<ApiResponse<void>>(`/teams/${teamId}`),

  getTeamMembers: (teamId: string) =>
    api.get<ApiResponse<{ user: User; role: string; joinedAt: string }[]>>(`/teams/${teamId}/members`),

  createInvitation: (teamId: string) =>
    api.post<ApiResponse<{ token: string; expiresAt: string }>>(`/teams/${teamId}/invitations`),

  getInvitation: (token: string) =>
    api.get<ApiResponse<{ team: Team; token: string; expiresAt: string }>>(`/teams/invitations/${token}`),

  acceptInvitation: (token: string) =>
    api.post<ApiResponse<Team>>(`/teams/invitations/${token}/accept`),
};

export const boardApi = {
  getTeamBoards: (teamId: string) =>
    api.get<ApiResponse<Board[]>>(`/teams/${teamId}/boards`),

  createBoard: (teamId: string, name: string, description?: string, columns?: BoardColumn[]) =>
    api.post<ApiResponse<Board>>(`/teams/${teamId}/boards`, { name, description, columns }),

  getBoard: (boardId: string) =>
    api.get<ApiResponse<Board>>(`/boards/${boardId}`),

  updateBoard: (boardId: string, name: string, description?: string) =>
    api.put<ApiResponse<Board>>(`/boards/${boardId}`, { name, description }),

  deleteBoard: (boardId: string) =>
    api.delete<ApiResponse<void>>(`/boards/${boardId}`),

  updateColumns: (boardId: string, columns: BoardColumn[]) =>
    api.put<ApiResponse<Board>>(`/boards/${boardId}/columns`, { columns }),
};

export const cardApi = {
  getBoardCards: (boardId: string, params?: {
    search?: string;
    assigneeIds?: string;
    tagIds?: string;
    priorities?: string;
    dueDateStart?: string;
    dueDateEnd?: string;
  }) =>
    api.get<ApiResponse<Card[]>>(`/boards/${boardId}/cards`, { params }),

  getCard: (cardId: string) =>
    api.get<ApiResponse<Card>>(`/cards/${cardId}`),

  createCard: (boardId: string, data: {
    columnId: string;
    title: string;
    description?: string;
    priority?: Priority;
    dueDate?: string;
    assigneeId?: string;
    tagIds?: string[];
  }) =>
    api.post<ApiResponse<Card>>(`/boards/${boardId}/cards`, data),

  updateCard: (cardId: string, data: {
    title?: string;
    description?: string;
    priority?: Priority;
    dueDate?: string;
    assigneeId?: string;
    tagIds?: string[];
    version?: number;
  }) =>
    api.put<ApiResponse<Card>>(`/cards/${cardId}`, data),

  moveCard: (cardId: string, columnId: string, position: number) =>
    api.put<ApiResponse<Card>>(`/cards/${cardId}/move`, { columnId, position }),

  deleteCard: (cardId: string) =>
    api.delete<ApiResponse<void>>(`/cards/${cardId}`),
};

export const commentApi = {
  getComments: (cardId: string) =>
    api.get<ApiResponse<Comment[]>>(`/cards/${cardId}/comments`),

  createComment: (cardId: string, content: string, parentId?: string) =>
    api.post<ApiResponse<Comment>>(`/cards/${cardId}/comments`, { content, parentId }),

  updateComment: (commentId: string, content: string) =>
    api.put<ApiResponse<Comment>>(`/comments/${commentId}`, { content }),

  deleteComment: (commentId: string) =>
    api.delete<ApiResponse<void>>(`/comments/${commentId}`),
};

export const fileApi = {
  getAttachments: (cardId: string) =>
    api.get<ApiResponse<Attachment[]>>(`/cards/${cardId}/attachments`),

  uploadAttachment: (cardId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post<ApiResponse<Attachment>>(`/cards/${cardId}/attachments`, formData, {
      headers: {
        'Content-Type': 'multipart/form-data',
      },
    });
  },

  deleteAttachment: (attachmentId: string) =>
    api.delete<ApiResponse<void>>(`/attachments/${attachmentId}`),
};

export const filterApi = {
  getFilters: (boardId: string) =>
    api.get<ApiResponse<UserFilter[]>>(`/boards/${boardId}/filters`),

  saveFilter: (boardId: string, name: string, criteria: Record<string, unknown>, isDefault?: boolean) =>
    api.post<ApiResponse<UserFilter>>(`/boards/${boardId}/filters`, { name, criteria, isDefault }),

  updateFilter: (filterId: string, data: { name?: string; criteria?: Record<string, unknown>; isDefault?: boolean }) =>
    api.put<ApiResponse<UserFilter>>(`/filters/${filterId}`, data),

  deleteFilter: (filterId: string) =>
    api.delete<ApiResponse<void>>(`/filters/${filterId}`),
};

export const automationApi = {
  getBoardRules: (boardId: string) =>
    api.get<ApiResponse<{ rules: AutomationRule[] }>>(`/automation/board/${boardId}`),

  getTeamRules: (teamId: string) =>
    api.get<ApiResponse<{ rules: AutomationRule[] }>>(`/automation/team/${teamId}`),

  createRule: (data: {
    teamId?: string;
    boardId?: string;
    name: string;
    description?: string;
    isEnabled?: boolean;
    priority?: number;
    triggerType: TriggerType;
    triggerConfig?: Record<string, unknown>;
    conditions: RuleCondition[];
    actions: RuleAction[];
  }) =>
    api.post<ApiResponse<{ rule: AutomationRule }>>('/automation', data),

  updateRule: (ruleId: string, data: Partial<AutomationRule>) =>
    api.put<ApiResponse<{ rule: AutomationRule }>>(`/automation/${ruleId}`, data),

  deleteRule: (ruleId: string) =>
    api.delete<ApiResponse<void>>(`/automation/${ruleId}`),

  getRuleExecutionLogs: (ruleId: string, limit = 50) =>
    api.get<ApiResponse<{ logs: RuleExecutionLog[] }>>(`/automation/${ruleId}/logs`, {
      params: { limit },
    }),
};

export const searchApi = {
  searchCards: (boardId: string, q: string, page = 1, limit = 50) =>
    api.get<ApiResponse<{
      cards: SearchResultCard[];
      total: number;
      suggestions: string[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>>(`/search/boards/${boardId}/cards`, {
      params: { q, page, limit },
    }),

  getSuggestions: (boardId: string, q: string) =>
    api.get<ApiResponse<{ suggestions: string[] }>>(`/search/boards/${boardId}/suggestions`, {
      params: { q },
    }),

  getSearchHistory: (boardId: string) =>
    api.get<ApiResponse<{ history: string[] }>>(`/search/boards/${boardId}/history`),

  clearSearchHistory: () =>
    api.delete<ApiResponse<void>>('/search/history'),
};

export const auditApi = {
  getBoardLogs: (boardId: string, params?: {
    page?: number;
    limit?: number;
    action?: string;
    actorId?: string;
    startDate?: string;
    endDate?: string;
  }) =>
    api.get<ApiResponse<{
      logs: AuditLog[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>>(`/audit/board/${boardId}`, { params }),

  getCardLogs: (cardId: string, params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse<{
      logs: AuditLog[];
      pagination: { page: number; limit: number; total: number; totalPages: number };
    }>>(`/audit/card/${cardId}`, { params }),
};

export default api;
