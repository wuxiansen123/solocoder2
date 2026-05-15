import axios from 'axios';
import { User, Interview, InterviewQuestion, ResumeParseResult, InterviewReport } from '../types';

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
  register: (data: { email?: string; phone?: string; password: string; nickname: string }) =>
    api.post('/auth/register', data),
  login: (data: { email?: string; phone?: string; password: string }) =>
    api.post('/auth/login', data),
  getMe: () => api.get('/auth/me'),
  updateProfile: (data: Partial<User>) => api.put('/auth/me', data),
};

export const resumeAPI = {
  upload: (file: File) => {
    const formData = new FormData();
    formData.append('file', file);
    return api.post<{ success: boolean; data: ResumeParseResult }>('/resume/upload', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    });
  },
};

export const interviewAPI = {
  create: (data: { interview_type: string; target_position: string; job_description: string; mode?: string }) =>
    api.post<{ success: boolean; data: Interview }>('/interviews', data),
  generateQuestions: (id: number) =>
    api.post<{ success: boolean; data: { questions_count: number } }>(`/interviews/${id}/generate-questions`),
  list: (page = 1, perPage = 10, status?: string) =>
    api.get<{ success: boolean; data: { interviews: Interview[]; total: number } }>('/interviews', {
      params: { page, per_page: perPage, status },
    }),
  get: (id: number) => api.get<{ success: boolean; data: Interview }>(`/interviews/${id}`),
  getQuestions: (id: number) =>
    api.get<{ success: boolean; data: InterviewQuestion[] }>(`/interviews/${id}/questions`),
  start: (id: number) => api.post(`/interviews/${id}/start`),
  submitAnswer: (interviewId: number, questionNumber: number, answer: string) =>
    api.post<{ success: boolean; data: { scores: any; comment: string } }>(
      `/interviews/${interviewId}/questions/${questionNumber}/answer`,
      { answer }
    ),
  complete: (id: number) => api.post<{ success: boolean; data: any }>(`/interviews/${id}/complete`),
  getReport: (id: number) =>
    api.get<{ success: boolean; data: InterviewReport }>(`/interviews/${id}/report`),
  getFollowUp: (interviewId: number, questionNumber: number, userAnswer: string) =>
    api.post<{ success: boolean; data: { follow_up_question: string } }>(
      `/interviews/${interviewId}/questions/${questionNumber}/follow-up`,
      { user_answer: userAnswer }
    ),
  getSampleAnswer: (interviewId: number, questionNumber: number) =>
    api.post<{ success: boolean; data: { sample_answer: string } }>(
      `/interviews/${interviewId}/questions/${questionNumber}/sample-answer`
    ),
  executeCode: (interviewId: number, code: string, language: string, inputData?: string) =>
    api.post<{ success: boolean; data: { output: string; error: string; execution_time: number } }>(
      `/interviews/${interviewId}/execute-code`,
      { code, language, input_data: inputData }
    ),
  uploadVideo: (interviewId: number, formData: FormData, chunkIndex: number, isLast: boolean) =>
    api.post<{ success: boolean }>(
      `/interviews/${interviewId}/upload-video`,
      formData,
      {
        params: { chunk_index: chunkIndex, is_last: isLast },
        headers: { 'Content-Type': 'multipart/form-data' }
      }
    ),
  getVideo: (interviewId: number) =>
    api.get(`/interviews/${interviewId}/video`, { responseType: 'blob' }),
  reassess: (interviewId: number) =>
    api.post<{ success: boolean; data: any }>(`/interviews/${interviewId}/reassess`),
}

export const organizationAPI = {
  create: (data: { name: string; size?: string; industry?: string }) =>
    api.post('/organizations', data),
  list: () => api.get('/organizations'),
  get: (id: number) => api.get(`/organizations/${id}`),
  inviteMember: (id: number, data: { email: string; role: string }) =>
    api.post(`/organizations/${id}/invite`, data),
  getMembers: (id: number) => api.get(`/organizations/${id}/members`),
  getStatistics: (id: number) => api.get(`/organizations/${id}/statistics`),
  createTemplate: (id: number, data: any) =>
    api.post(`/organizations/${id}/templates`, data),
  getTemplates: (id: number) => api.get(`/organizations/${id}/templates`),
  assignInterview: (id: number, data: any) =>
    api.post(`/organizations/${id}/assign-interview`, data),
}

export const questionBankAPI = {
  create: (data: any) => api.post('/question-bank', data),
  list: (page = 1, perPage = 20, filters?: any) =>
    api.get('/question-bank', { params: { page, per_page: perPage, ...filters } }),
  getHot: (limit = 20) => api.get(`/question-bank/hot`, { params: { limit } }),
  getRecommendations: (position: string, count = 12) =>
    api.get('/question-bank/recommendations', { params: { position, count } }),
  toggleFavorite: (id: number) => api.post(`/question-bank/${id}/favorite`),
  like: (id: number) => api.post(`/question-bank/${id}/like`),
}

export const codeAPI = {
  execute: (data: { code: string; language: string; input_data?: string }) =>
    api.post('/code/execute', data),
  getLanguages: () => api.get('/code/languages'),
}

export const analyticsAPI = {
  getGrowth: () => api.get('/analytics/personal/growth'),
  getWeaknesses: () => api.get('/analytics/personal/weaknesses'),
  getPositionMatch: (position: string) =>
    api.get('/analytics/personal/position-match', { params: { position } }),
  compareInterviews: (interviewIds: string) =>
    api.get('/analytics/interview/compare', { params: { interview_ids: interviewIds } }),
}

export const notificationAPI = {
  list: (page = 1, perPage = 20, unreadOnly = false) =>
    api.get('/notifications', { params: { page, per_page: perPage, unread_only: unreadOnly } }),
  getUnreadCount: () => api.get('/notifications/unread-count'),
  markAsRead: (id: number) => api.post(`/notifications/${id}/read`),
  markAllAsRead: () => api.post('/notifications/read-all'),
  shareInterview: (id: number, expiresInDays = 7) =>
    api.post(`/notifications/interviews/${id}/share`, { expires_in_days: expiresInDays }),
  getSharedInterview: (token: string) => api.get(`/notifications/share/${token}`),
  addComment: (id: number, questionIndex: number, content: string) =>
    api.post(`/notifications/interviews/${id}/comments`, { question_index: questionIndex, content }),
  getComments: (id: number) => api.get(`/notifications/interviews/${id}/comments`),
  replyComment: (id: number, reply: string) =>
    api.post(`/notifications/comments/${id}/reply`, { reply }),
};

export default api;
