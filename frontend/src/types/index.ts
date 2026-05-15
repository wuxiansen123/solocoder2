export interface User {
  id: number;
  email?: string;
  phone?: string;
  nickname: string;
  education?: string;
  experience_years?: number;
  target_position?: string;
  total_interviews: number;
  average_score: number;
  created_at: string;
  last_login?: string;
}

export interface LoginResponse {
  access_token: string;
  token_type: string;
  user: User;
}

export type InterviewType = 'technical' | 'behavioral' | 'general';
export type InterviewStatus = 'pending' | 'ongoing' | 'completed';
export type InterviewMode = 'normal' | 'pressure' | 'timeboxed';
export type QuestionStatus = 'pending' | 'answered' | 'skipped';
export type QuestionType = 'text' | 'coding' | 'design' | 'choice' | 'stress';

export interface Interview {
  id: number;
  user_id: number;
  interview_type: InterviewType;
  target_position: string;
  job_description: string;
  status: InterviewStatus;
  mode: InterviewMode;
  total_questions: number;
  completed_questions: number;
  current_score: number;
  final_score?: {
    completeness: number;
    clarity: number;
    depth: number;
    fluency: number;
    total: number;
  };
  voice_analysis?: {
    speed: number;
    pause_freq: number;
    volume_std: number;
    confidence_score: number;
  };
  keyword_hits?: Record<string, number>;
  video_url?: string;
  started_at?: string;
  ended_at?: string;
  created_at: string;
}

export interface InterviewQuestion {
  id: number;
  interview_id: number;
  question_number: number;
  question_content: string;
  question_type: QuestionType;
  options?: string[];
  user_answer?: string;
  scores?: {
    completeness: number;
    clarity: number;
    depth: number;
    fluency: number;
  };
  ai_comment?: string;
  sample_answer?: string;
  status: QuestionStatus;
  follow_up_count: number;
  follow_up_questions?: string[];
}

export interface ResumeParseResult {
  skills: string[];
  companies: string[];
  education: string[];
  raw_text: string;
}

export interface InterviewReport {
  user: User;
  interview: Interview;
  questions: InterviewQuestion[];
  overall_scores: {
    completeness: number;
    clarity: number;
    depth: number;
    fluency: number;
    total: number;
  };
  strengths: string[];
  improvements: string[];
  recommendations: string[];
  voice_analysis?: {
    speed: number;
    pause_freq: number;
    volume_std: number;
    confidence_score: number;
  };
  keyword_hits?: Record<string, number>;
}

export interface Organization {
  id: number;
  name: string;
  size?: string;
  industry?: string;
  creator_id: number;
  created_at: string;
}

export interface OrganizationMember {
  id: number;
  organization_id: number;
  user_id: number;
  role: 'admin' | 'interviewer' | 'candidate';
  joined_at: string;
  user: User;
}

export interface InterviewTemplate {
  id: number;
  organization_id: number;
  name: string;
  interview_type: InterviewType;
  questions: any[];
  scoring_weights: any;
  passing_score: number;
  created_at: string;
  updated_at: string;
}

export interface QuestionBankQuestion {
  id: number;
  question_content: string;
  question_type: QuestionType;
  position_category?: string;
  difficulty_level?: 'beginner' | 'intermediate' | 'advanced' | 'expert';
  tags?: string[];
  use_count: number;
  like_count: number;
  is_favorite?: boolean;
  is_liked?: boolean;
  creator_id: number;
  created_at: string;
  status: 'public' | 'private' | 'pending';
}

export interface Notification {
  id: number;
  user_id: number;
  type: 'interview_complete' | 'report_ready' | 'task_assigned' | 'reminder' | 'comment';
  title: string;
  content: any;
  related_id?: number;
  is_read: boolean;
  created_at: string;
}

export interface ReportComment {
  id: number;
  interview_id: number;
  question_index: number;
  commenter_id: number;
  content: string;
  reply?: string;
  created_at: string;
  commenter: User;
}

export interface UserSkillSnapshot {
  id: number;
  user_id: number;
  dimension_scores: {
    completeness: number;
    clarity: number;
    depth: number;
    fluency: number;
    confidence: number;
  };
  overall_score: number;
  interview_id: number;
  created_at: string;
}
