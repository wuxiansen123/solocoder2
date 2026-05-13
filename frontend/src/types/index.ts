export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  isActive: boolean;
  preferences: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  owner?: User;
  role?: 'admin' | 'editor' | 'viewer';
  settings: Record<string, any>;
  createdAt: string;
  updatedAt: string;
}

export interface TeamMember {
  id: string;
  teamId: string;
  userId: string;
  user?: User;
  role: 'admin' | 'editor' | 'viewer';
  joinedAt: string;
}

export interface FormFieldConfig {
  label?: string;
  placeholder?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
  min?: number;
  max?: number;
  step?: number;
  minDate?: string;
  maxDate?: string;
  pattern?: string;
  patternMessage?: string;
  rows?: number;
  options?: Array<{ value: string; label: string; dependency?: string; dependencies?: string[] }>;
  maxSize?: number;
  allowedTypes?: string[];
  multiple?: boolean;
  maxFiles?: number;
  maxFileSize?: number;
  conditions?: ConditionConfig;
  optionFilters?: OptionFilter[];
  sectionId?: string;
  [key: string]: any;
}

export interface ConditionConfig {
  logic?: 'and' | 'or';
  conditions?: SingleCondition[];
  groups?: ConditionConfig[];
}

export interface SingleCondition {
  fieldId: string;
  operator: string;
  value?: any;
  values?: any[];
}

export interface OptionFilter {
  parentFieldId: string;
  type: string;
}

export interface FormSection {
  id: string;
  title: string;
  description?: string;
  position?: number;
  jumpRules?: JumpRule[];
}

export interface JumpRule {
  conditions: ConditionConfig;
  targetSectionId: string;
}

export interface FormField {
  id: string;
  type: string;
  position: number;
  config: FormFieldConfig;
}

export interface ThemeConfig {
  primaryColor?: string;
  secondaryColor?: string;
  backgroundColor?: string;
  textColor?: string;
  fontFamily?: string;
  columns?: number;
  borderRadius?: string;
}

export interface Form {
  id: string;
  teamId: string;
  creatorId: string;
  creator?: User;
  title: string;
  description?: string;
  status: 'draft' | 'published' | 'closed';
  currentVersion: number;
  publishedVersion?: number;
  publishedAt?: string;
  closedAt?: string;
  themeConfig: ThemeConfig;
  thankYouMessage?: string;
  redirectUrl?: string;
  isAnonymousAllowed: boolean;
  submissionsLimit?: number;
  submissionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface FormVersion {
  id: string;
  formId: string;
  versionNumber: number;
  title: string;
  description?: string;
  themeConfig: ThemeConfig;
  thankYouMessage?: string;
  redirectUrl?: string;
  createdBy: string;
  creator?: User;
  createdAt: string;
}

export interface SubmissionData {
  [fieldId: string]: any;
}

export interface Submission {
  id: string;
  formId: string;
  versionNumber: number;
  submitterId?: string;
  submitter?: User;
  submitterIp?: string;
  submitterUserAgent?: string;
  data: SubmissionData;
  files?: UploadedFile[];
  approvalStatus?: 'draft' | 'pending_approval' | 'approved' | 'rejected';
  currentApprovalLevel?: number;
  approvedAt?: string;
  rejectedAt?: string;
  rejectReason?: string;
  currentLevel?: number;
  totalLevels?: number;
  createdAt: string;
}

export interface ApprovalFlow {
  id: string;
  formId: string;
  versionNumber: number;
  name?: string;
  description?: string;
  isEnabled: boolean;
  nodes?: ApprovalNode[];
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalNode {
  id: string;
  flowId: string;
  level: number;
  nodeType: 'approver' | 'cc' | 'condition';
  approverType?: 'user' | 'role' | 'creator';
  approverId?: string;
  approverRole?: string;
  approver?: User;
  timeoutHours?: number;
  timeoutAction?: 'auto_pass' | 'auto_reject' | 'notify';
  conditions?: ConditionConfig;
  config?: Record<string, any>;
  position: number;
  createdAt: string;
}

export interface ApprovalLog {
  id: string;
  submissionId: string;
  nodeId?: string;
  approverId?: string;
  approver?: User;
  action: string;
  level: number;
  comment?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface Notification {
  id: string;
  userId: string;
  type: string;
  title: string;
  content?: string;
  metadata?: Record<string, any>;
  isRead: boolean;
  readAt?: string;
  relatedType?: string;
  relatedId?: string;
  createdAt: string;
}

export interface ApiTokenInfo {
  id: string;
  name: string;
  description?: string;
  tokenPrefix: string;
  permissions: Record<string, boolean>;
  expiresAt?: string;
  lastUsedAt?: string;
  isActive: boolean;
  createdAt: string;
}

export interface ScheduledExport {
  id: string;
  formId: string;
  name: string;
  description?: string;
  exportType: 'csv' | 'excel';
  frequency: 'daily' | 'weekly' | 'monthly' | 'custom';
  scheduleConfig: Record<string, any>;
  destinationType: 'email' | 'ftp' | 'sftp' | 'api';
  destinationConfig: Record<string, any>;
  filters?: Record<string, any>;
  isEnabled: boolean;
  lastRunAt?: string;
  nextRunAt?: string;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WebhookLog {
  id: string;
  formId: string;
  webhookIndex: number;
  eventType: string;
  submissionId?: string;
  url: string;
  status: 'pending' | 'success' | 'failed' | 'retrying';
  retryCount: number;
  errorMessage?: string;
  createdAt: string;
}

export interface ImportRecord {
  id: string;
  formId: string;
  userId: string;
  fileName?: string;
  totalCount: number;
  successCount: number;
  failedCount: number;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  fieldMapping?: Record<string, string>;
  errorDetails?: any[];
  startedAt?: string;
  finishedAt?: string;
  createdAt: string;
}

export interface NotificationConfig {
  newSubmissionNotify?: boolean;
  confirmationEmail?: {
    enabled: boolean;
    emailField?: string;
    subjectTemplate?: string;
    bodyTemplate?: string;
    additionalEmails?: string[];
  };
}

export interface Form extends FormBase {
  sections?: FormSection[];
  approvalConfig?: ApprovalConfig;
  notificationConfig?: NotificationConfig;
  webhooks?: WebhookConfig[];
  scheduledExports?: ScheduledExport[];
}

interface FormBase {
  id: string;
  teamId: string;
  creatorId: string;
  creator?: User;
  title: string;
  description?: string;
  status: 'draft' | 'published' | 'closed';
  currentVersion: number;
  publishedVersion?: number;
  publishedAt?: string;
  closedAt?: string;
  themeConfig: ThemeConfig;
  thankYouMessage?: string;
  redirectUrl?: string;
  isAnonymousAllowed: boolean;
  submissionsLimit?: number;
  submissionsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ApprovalConfig {
  isEnabled?: boolean;
  [key: string]: any;
}

export interface WebhookConfig {
  url: string;
  secret?: string;
  headers?: Record<string, string>;
  events?: string[];
  enabled?: boolean;
}

export interface UploadedFile {
  id: string;
  submissionId: string;
  fieldId: string;
  originalName: string;
  storedName: string;
  filePath: string;
  fileSize: number;
  mimeType?: string;
  fileUrl: string;
  createdAt: string;
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
  version?: string;
}

export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

export interface PublishedForm {
  id: string;
  title: string;
  description?: string;
  status: string;
  version: number;
  themeConfig: ThemeConfig;
  thankYouMessage?: string;
  redirectUrl?: string;
  isAnonymousAllowed: boolean;
  submissionsLimit?: number;
  fields: FormField[];
}

export interface FieldType {
  type: string;
  label: string;
  icon: string;
  defaultConfig: Partial<FormFieldConfig>;
}
