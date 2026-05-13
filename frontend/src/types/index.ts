export interface User {
  id: string;
  email: string;
  name: string;
  avatarUrl?: string;
  isActive: boolean;
  emailVerifiedAt?: string;
  lastLoginAt?: string;
  createdAt: string;
  updatedAt: string;
}

export type UserRole = 'admin' | 'editor' | 'viewer';

export interface TeamMember extends User {
  role: UserRole;
  joinedAt: string;
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  ownerId: string;
  owner?: User;
  createdAt: string;
  updatedAt: string;
  role?: UserRole;
}

export interface TeamInvitation {
  id: string;
  teamId: string;
  invitedBy: string;
  token: string;
  expiresAt: string;
  isUsed: boolean;
  usedBy?: string;
  usedAt?: string;
  createdAt: string;
  team?: Team;
}

export interface Tag {
  id: string;
  boardId: string;
  name: string;
  color: string;
  createdAt: string;
}

export interface BoardColumn {
  id: string;
  boardId: string;
  name: string;
  position: number;
  wipLimit?: number;
  color?: string;
  settings?: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export type Priority = 'urgent' | 'high' | 'medium' | 'low';

export interface Card {
  id: string;
  boardId: string;
  columnId: string;
  creatorId: string;
  assigneeId?: string;
  title: string;
  description?: string;
  priority: Priority;
  dueDate?: string;
  position: number;
  version: number;
  createdAt: string;
  updatedAt: string;
  creator?: User;
  assignee?: User;
  tags?: Tag[];
  comments?: Comment[];
  attachments?: Attachment[];
  activities?: CardActivity[];
}

export interface Comment {
  id: string;
  cardId: string;
  userId: string;
  parentId?: string;
  content: string;
  mentions?: string[];
  createdAt: string;
  updatedAt: string;
  user?: User;
  replies?: Comment[];
}

export interface Attachment {
  id: string;
  cardId: string;
  uploadedBy: string;
  originalName: string;
  storedName: string;
  filePath: string;
  fileSize: number;
  mimeType?: string;
  fileUrl: string;
  createdAt: string;
  uploader?: User;
}

export interface CardActivity {
  id: string;
  cardId: string;
  userId?: string;
  action: string;
  oldValues?: Record<string, unknown>;
  newValues?: Record<string, unknown>;
  createdAt: string;
  user?: User;
}

export interface Board {
  id: string;
  teamId: string;
  creatorId: string;
  name: string;
  description?: string;
  settings?: Record<string, unknown>;
  role?: UserRole;
  createdAt: string;
  updatedAt: string;
  creator?: User;
  boardColumns?: BoardColumn[];
  tags?: Tag[];
}

export interface UserFilter {
  id: string;
  userId: string;
  boardId: string;
  name: string;
  criteria: FilterCriteria;
  isDefault: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FilterCriteria {
  search?: string;
  assigneeIds?: string[];
  tagIds?: string[];
  priorities?: Priority[];
  dueDateStart?: string;
  dueDateEnd?: string;
}

export interface AuthResponse {
  user: User;
  accessToken: string;
  refreshToken: string;
}

export type TriggerType = 'card_created' | 'card_moved' | 'card_due' | 'card_updated' | 'member_added';

export type ConditionType =
  | 'card_has_tag'
  | 'card_no_tag'
  | 'card_priority_is'
  | 'card_priority_is_not'
  | 'card_assignee_is'
  | 'card_assignee_is_not'
  | 'card_moved_from'
  | 'card_moved_to'
  | 'card_title_contains'
  | 'card_description_contains';

export type ActionType =
  | 'move_card'
  | 'assign_to'
  | 'add_tag'
  | 'remove_tag'
  | 'set_priority'
  | 'set_due_date'
  | 'send_notification';

export interface RuleCondition {
  type: ConditionType;
  values?: string[];
  value?: string;
}

export interface RuleAction {
  type: ActionType;
  config?: Record<string, unknown>;
}

export interface AutomationRule {
  id: string;
  teamId?: string;
  boardId?: string;
  name: string;
  description?: string;
  isEnabled: boolean;
  priority: number;
  triggerType: TriggerType;
  triggerConfig?: Record<string, unknown>;
  conditions: RuleCondition[];
  actions: RuleAction[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface RuleExecutionLog {
  id: string;
  ruleId: string;
  triggerEvent: string;
  targetType: string;
  targetId: string;
  matchedConditions?: RuleCondition[];
  executedActions?: Array<{ action: string; success: boolean }>;
  status: 'success' | 'failed' | 'partial' | 'skipped';
  errorMessage?: string;
  executedAt: string;
  executionTimeMs?: number;
}

export interface AuditLog {
  id: string;
  actorId?: string;
  actorType: 'user' | 'system' | 'automation';
  action: string;
  targetType: string;
  targetId?: string;
  boardId?: string;
  teamId?: string;
  changes?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
  ipAddress?: string;
  createdAt: string;
  actor?: {
    id: string;
    name: string;
    email: string;
  };
}

export interface SearchResultCard extends Card {
  highlight?: {
    title: string;
    description: string | null;
  };
}

export interface ApiResponse<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  version?: number;
}
