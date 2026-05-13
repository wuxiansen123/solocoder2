import axios, { AxiosInstance, AxiosResponse } from 'axios';
import type { ApiResponse, User, Team, Form, FormField, Submission, PublishedForm, TeamMember, FormVersion } from '../types';

const API_BASE_URL = '/api';

export const getAccessToken = () => localStorage.getItem('accessToken');
export const getRefreshToken = () => localStorage.getItem('refreshToken');

export const setAuthTokens = (accessToken: string, refreshToken: string) => {
  localStorage.setItem('accessToken', accessToken);
  localStorage.setItem('refreshToken', refreshToken);
};

export const clearAuthTokens = () => {
  localStorage.removeItem('accessToken');
  localStorage.removeItem('refreshToken');
};

const api: AxiosInstance = axios.create({
  baseURL: API_BASE_URL,
  timeout: 30000,
});

api.interceptors.request.use(
  (config) => {
    const token = getAccessToken();
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const originalRequest = error.config;

    if (error.response?.status === 401 && !originalRequest._retry) {
      originalRequest._retry = true;
      const refreshToken = getRefreshToken();

      if (refreshToken) {
        try {
          const response = await axios.post<ApiResponse<{ accessToken: string; user: User }>>(
            `${API_BASE_URL}/auth/refresh-token`,
            { refreshToken }
          );

          if (response.data.success && response.data.data) {
            setAuthTokens(response.data.data.accessToken, refreshToken);
            originalRequest.headers.Authorization = `Bearer ${response.data.data.accessToken}`;
            return api(originalRequest);
          }
        } catch (refreshError) {
          clearAuthTokens();
          window.location.href = '/login';
        }
      }

      clearAuthTokens();
      window.location.href = '/login';
    }

    return Promise.reject(error);
  }
);

export const authApi = {
  register: (email: string, password: string, name: string) =>
    api.post<ApiResponse<{ user: User; team: Team }>>('/auth/register', { email, password, name }),

  login: (email: string, password: string) =>
    api.post<ApiResponse<{ user: User; accessToken: string; refreshToken: string }>>('/auth/login', { email, password }),

  logout: (refreshToken: string) =>
    api.post<ApiResponse>('/auth/logout', { refreshToken }),

  getCurrentUser: () =>
    api.get<ApiResponse<{ user: User }>>('/auth/me'),

  refreshToken: (refreshToken: string) =>
    api.post<ApiResponse<{ accessToken: string; user: User }>>('/auth/refresh-token', { refreshToken }),
};

export const teamApi = {
  getUserTeams: () =>
    api.get<ApiResponse<{ teams: Team[] }>>('/teams/my'),

  getTeamById: (teamId: string) =>
    api.get<ApiResponse<{ team: Team }>>(`/teams/${teamId}`),

  createTeam: (name: string, description?: string) =>
    api.post<ApiResponse<{ team: Team }>>('/teams', { name, description }),

  updateTeam: (teamId: string, data: Partial<Team>) =>
    api.put<ApiResponse<{ team: Team }>>(`/teams/${teamId}`, data),

  deleteTeam: (teamId: string) =>
    api.delete<ApiResponse>(`/teams/${teamId}`),

  getMembers: (teamId: string) =>
    api.get<ApiResponse<{ members: TeamMember[] }>>(`/teams/${teamId}/members`),

  updateMemberRole: (teamId: string, memberId: string, role: string) =>
    api.put<ApiResponse<{ memberId: string; role: string }>>(`/teams/${teamId}/members/${memberId}/role`, { role }),

  removeMember: (teamId: string, memberId: string) =>
    api.delete<ApiResponse>(`/teams/${teamId}/members/${memberId}`),

  createInvitation: (teamId: string) =>
    api.post<ApiResponse<{ invitation: { token: string; expiresAt: string; expiresInHours: number } }>>(`/teams/${teamId}/invitations`),

  acceptInvitation: (token: string) =>
    api.post<ApiResponse<{ team: Team; role: string }>>(`/teams/invitations/${token}/accept`),

  getInvitations: (teamId: string) =>
    api.get<ApiResponse<{ invitations: any[] }>>(`/teams/${teamId}/invitations`),
};

export const formApi = {
  getTeamForms: (teamId: string) =>
    api.get<ApiResponse<{ forms: Form[] }>>(`/teams/${teamId}/forms`),

  getFormById: (formId: string) =>
    api.get<ApiResponse<{ form: Form }>>(`/forms/${formId}`),

  createForm: (teamId: string, data: Partial<Form>) =>
    api.post<ApiResponse<{ form: Form }>>(`/teams/${teamId}/forms`, data),

  updateForm: (formId: string, data: Partial<Form>) =>
    api.put<ApiResponse<{ form: Form }>>(`/forms/${formId}`, data),

  deleteForm: (formId: string) =>
    api.delete<ApiResponse>(`/forms/${formId}`),

  publishForm: (formId: string) =>
    api.post<ApiResponse<Form & { shareUrl: string }>>(`/forms/${formId}/publish`),

  closeForm: (formId: string) =>
    api.post<ApiResponse<{ form: Form }>>(`/forms/${formId}/close`),

  startEditing: (formId: string) =>
    api.post<ApiResponse<Form & { isDraftVersion?: boolean }>>(`/forms/${formId}/edit`),

  getVersions: (formId: string) =>
    api.get<ApiResponse<{ versions: FormVersion[] }>>(`/forms/${formId}/versions`),

  updateTheme: (formId: string, themeConfig: any) =>
    api.put<ApiResponse<{ form: Form }>>(`/forms/${formId}/theme`, themeConfig),
};

export const fieldApi = {
  getFormFields: (formId: string, version?: number) =>
    api.get<ApiResponse<{ fields: FormField[] }>>(`/forms/${formId}/fields`, {
      params: version ? { version } : {},
    }),

  createField: (formId: string, field: { type: string; position?: number; config?: any }) =>
    api.post<ApiResponse<{ field: FormField }>>(`/forms/${formId}/fields`, field),

  updateField: (formId: string, fieldId: string, data: { config?: any }) =>
    api.put<ApiResponse<{ field: FormField }>>(`/forms/${formId}/fields/${fieldId}`, data),

  deleteField: (formId: string, fieldId: string) =>
    api.delete<ApiResponse>(`/forms/${formId}/fields/${fieldId}`),

  copyField: (formId: string, fieldId: string) =>
    api.post<ApiResponse<{ field: FormField }>>(`/forms/${formId}/fields/${fieldId}/copy`),

  moveField: (formId: string, fieldId: string, position: number) =>
    api.post<ApiResponse<{ fields: FormField[] }>>(`/forms/${formId}/fields/${fieldId}/move`, { position }),

  reorderFields: (formId: string, order: string[]) =>
    api.post<ApiResponse<{ fields: FormField[] }>>(`/forms/${formId}/fields/reorder`, { order }),

  batchUpdate: (formId: string, updates: Array<{ id: string; config: any }>) =>
    api.post<ApiResponse<{ fields: FormField[] }>>(`/forms/${formId}/fields/batch`, { updates }),
};

export const submissionApi = {
  getPublishedForm: (formId: string) =>
    api.get<ApiResponse<{ form: PublishedForm }>>(`/public/forms/${formId}`),

  submitForm: (formId: string, data: any, files?: { [fieldId: string]: File }) => {
    if (files && Object.keys(files).length > 0) {
      const formData = new FormData();
      formData.append('data', JSON.stringify(data));
      Object.entries(files).forEach(([fieldId, file]) => {
        formData.append(fieldId, file);
      });
      return api.post<ApiResponse<{ submissionId: string; thankYouMessage?: string; redirectUrl?: string }>>(
        `/public/forms/${formId}/submit`,
        formData,
        { headers: { 'Content-Type': 'multipart/form-data' } }
      );
    }
    return api.post<ApiResponse<{ submissionId: string; thankYouMessage?: string; redirectUrl?: string }>>(
      `/public/forms/${formId}/submit`,
      data
    );
  },

  getFormSubmissions: (formId: string, params?: {
    page?: number;
    limit?: number;
    search?: string;
    searchField?: string;
    startDate?: string;
    endDate?: string;
  }) =>
    api.get<ApiResponse<{ submissions: Submission[]; pagination: any }>>(`/forms/${formId}/submissions`, { params }),

  getSubmission: (submissionId: string) =>
    api.get<ApiResponse<{ submission: Submission }>>(`/submissions/${submissionId}`),

  deleteSubmission: (submissionId: string) =>
    api.delete<ApiResponse>(`/submissions/${submissionId}`),

  deleteSubmissions: (formId: string, submissionIds: string[]) =>
    api.post<ApiResponse>(`/forms/${formId}/submissions/batch-delete`, { submissionIds }),
};

export const exportApi = {
  getExportStats: (formId: string) =>
    api.get<ApiResponse<{ formTitle: string; totalSubmissions: number; fieldsCount: number; estimatedCsvSize: number }>>(`/forms/${formId}/export/stats`),

  exportToCSV: (formId: string) =>
    api.get(`/forms/${formId}/export/csv`, { responseType: 'blob' }),

  exportToExcel: (formId: string) =>
    api.get(`/forms/${formId}/export/excel`, { responseType: 'blob' }),
};

export const approvalApi = {
  getMyPendingApprovals: (teamId?: string) =>
    api.get<ApiResponse<{ submissions: any[] }>>('/submissions/pending', { params: teamId ? { teamId } : {} }),

  getApprovalFlow: (formId: string) =>
    api.get<ApiResponse<{ flow: any }>>(`/forms/${formId}/approval-flow`),

  createApprovalFlow: (formId: string, data: any) =>
    api.post<ApiResponse<{ flow: any }>>(`/forms/${formId}/approval-flow`, data),

  updateApprovalFlow: (formId: string, data: any) =>
    api.put<ApiResponse<{ flow: any }>>(`/forms/${formId}/approval-flow`, data),

  deleteApprovalFlow: (formId: string) =>
    api.delete<ApiResponse>(`/forms/${formId}/approval-flow`),

  approveSubmission: (submissionId: string, comment?: string) =>
    api.post<ApiResponse>(`/submissions/${submissionId}/approve`, { comment }),

  rejectSubmission: (submissionId: string, reason?: string) =>
    api.post<ApiResponse>(`/submissions/${submissionId}/reject`, { reason }),

  transferApproval: (submissionId: string, toUserId: string, reason?: string) =>
    api.post<ApiResponse>(`/submissions/${submissionId}/transfer`, { toUserId, reason }),

  resubmitSubmission: (submissionId: string, data?: any) =>
    api.post<ApiResponse>(`/submissions/${submissionId}/resubmit`, { data }),

  getApprovalLogs: (submissionId: string) =>
    api.get<ApiResponse<{ logs: any[] }>>(`/submissions/${submissionId}/approval-logs`),
};

export const integrationApi = {
  getWebhookLogs: (formId: string, params?: { page?: number; limit?: number; status?: string; eventType?: string }) =>
    api.get<ApiResponse>(`/integration/forms/${formId}/webhook-logs`, { params }),

  createScheduledExport: (formId: string, data: any) =>
    api.post<ApiResponse<{ export: any }>>(`/integration/forms/${formId}/scheduled-exports`, data),

  updateScheduledExport: (exportId: string, data: any) =>
    api.put<ApiResponse<{ export: any }>>(`/integration/scheduled-exports/${exportId}`, data),

  deleteScheduledExport: (exportId: string) =>
    api.delete<ApiResponse>(`/integration/scheduled-exports/${exportId}`),

  runExportNow: (exportId: string) =>
    api.post<ApiResponse>(`/integration/scheduled-exports/${exportId}/run`),

  getExportLogs: (exportId: string, params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse>(`/integration/scheduled-exports/${exportId}/logs`, { params }),

  createApiToken: (teamId: string, data: any) =>
    api.post<ApiResponse<{ token: string; tokenRecord: any }>>(`/integration/teams/${teamId}/api-tokens`, data),

  getTeamTokens: (teamId: string) =>
    api.get<ApiResponse<{ tokens: any[] }>>(`/integration/teams/${teamId}/api-tokens`),

  revokeToken: (teamId: string, tokenId: string) =>
    api.delete<ApiResponse>(`/integration/teams/${teamId}/api-tokens/${tokenId}`),

  previewImport: (formId: string, file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post<ApiResponse>(`/integration/forms/${formId}/import/preview`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  executeImport: (formId: string, file: File, fieldMapping: Record<string, string>) => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('fieldMapping', JSON.stringify(fieldMapping));
    return api.post<ApiResponse>(`/integration/forms/${formId}/import`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },

  getImportHistory: (formId: string, params?: { page?: number; limit?: number }) =>
    api.get<ApiResponse>(`/integration/forms/${formId}/import-history`, { params }),

  getImportRecord: (importId: string) =>
    api.get<ApiResponse<{ record: any }>>(`/integration/imports/${importId}`),
};

export const advancedApi = {
  getMyNotifications: (params?: { page?: number; limit?: number; isRead?: boolean; type?: string }) =>
    api.get<ApiResponse>('/advanced/notifications', { params }),

  markNotificationRead: (notificationId: string) =>
    api.put<ApiResponse>(`/advanced/notifications/${notificationId}/read`),

  markAllNotificationsRead: () =>
    api.put<ApiResponse>('/advanced/notifications/read-all'),

  deleteNotification: (notificationId: string) =>
    api.delete<ApiResponse>(`/advanced/notifications/${notificationId}`),

  getTeamFiles: (teamId: string, params?: {
    page?: number;
    limit?: number;
    formId?: string;
    startDate?: string;
    endDate?: string;
    fileType?: string;
    search?: string;
  }) =>
    api.get<ApiResponse>(`/advanced/files/teams/${teamId}`, { params }),

  getFormFiles: (formId: string, params?: {
    page?: number;
    limit?: number;
    startDate?: string;
    endDate?: string;
    fileType?: string;
    search?: string;
    fieldId?: string;
  }) =>
    api.get<ApiResponse>(`/advanced/files/forms/${formId}`, { params }),

  getFileStats: (formId: string) =>
    api.get<ApiResponse<{ stats: any }>>(`/advanced/files/forms/${formId}/stats`),

  getFile: (fileId: string) =>
    api.get<ApiResponse<{ file: any }>>(`/advanced/files/${fileId}`),

  deleteFile: (fileId: string) =>
    api.delete<ApiResponse>(`/advanced/files/${fileId}`),

  deleteFiles: (fileIds: string[]) =>
    api.post<ApiResponse>('/advanced/files/batch-delete', { fileIds }),

  getEmailLogs: (params?: { formId?: string; submissionId?: string; status?: string; page?: number; limit?: number }) =>
    api.get<ApiResponse>('/advanced/email-logs', { params }),
};

export default api;
