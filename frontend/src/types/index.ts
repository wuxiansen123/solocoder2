export interface User {
  id: string;
  email: string;
  name: string;
  avatar?: string;
  created_at: string;
  updated_at: string;
}

export interface Team {
  id: string;
  name: string;
  description?: string;
  created_by: string;
  role?: 'admin' | 'editor' | 'viewer';
  created_at: string;
  updated_at: string;
}

export interface TeamMember {
  user_id: string;
  team_id: string;
  role: 'admin' | 'editor' | 'viewer';
  user: User;
  joined_at: string;
}

export interface Block {
  id: string;
  type: BlockType;
  content: string;
  properties?: BlockProperties;
}

export type BlockType =
  | 'paragraph'
  | 'heading1'
  | 'heading2'
  | 'heading3'
  | 'heading4'
  | 'heading5'
  | 'heading6'
  | 'bulletList'
  | 'numberedList'
  | 'todoList'
  | 'codeBlock'
  | 'blockquote'
  | 'divider'
  | 'image'
  | 'table'
  | 'math'
  | 'diagram'
  | 'embed'
  | 'video'
  | 'toc';

export interface BlockProperties {
  checked?: boolean;
  language?: string;
  caption?: string;
  columns?: number;
  rows?: number;
  cells?: TableCell[][];
  src?: string;
  alt?: string;
  
  align?: 'left' | 'center' | 'right';
  
  math?: string;
  
  chartType?: 'flowchart' | 'sequenceDiagram' | 'gantt' | 'classDiagram';
  diagramCode?: string;
  
  url?: string;
  width?: number;
  height?: number;
  
  videoPlatform?: 'youtube' | 'bilibili' | 'video';
  videoId?: string;
  
  showLineNumbers?: boolean;
  isFolded?: boolean;
}

export interface TableCell {
  content: string;
  colSpan?: number;
  rowSpan?: number;
  isHeader?: boolean;
}

export interface Document {
  id: string;
  team_id: string;
  parent_id?: string;
  title: string;
  blocks: Block[];
  created_by: string;
  is_starred: boolean;
  is_trashed: boolean;
  deleted_at?: string;
  created_at: string;
  updated_at: string;
  tags?: Tag[];
  children?: Document[];
}

export interface Tag {
  id: string;
  team_id: string;
  name: string;
  color: string;
  created_at: string;
}

export interface DocumentPermission {
  id: string;
  document_id: string;
  user_id?: string;
  team_id?: string;
  permission: 'view' | 'edit' | 'comment' | 'manage';
  inherited?: boolean;
}

export interface DocumentShare {
  id: string;
  document_id: string;
  token: string;
  is_password_protected: boolean;
  password_hash?: string;
  expires_at?: string;
  created_by: string;
  created_at: string;
}

export interface Collaborator {
  id: string;
  name: string;
  avatar?: string;
  color: string;
  selection?: {
    anchor: number;
    focus: number;
  };
  cursor?: {
    path: number[];
    offset: number;
  };
}

export interface ApiResponse<T = any> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface SearchResult {
  document_id: string;
  title: string;
  title_highlight?: string;
  content_highlight?: string;
  updated_at: string;
  created_by: string;
  author_name: string;
}

export interface Operation {
  type: 'insert' | 'delete' | 'set_node' | 'split_node' | 'merge_node' | 'move_node';
  path: number[];
  offset?: number;
  text?: string;
  node?: any;
  properties?: any;
  newProperties?: any;
  position?: number[];
}

export interface VersionHistory {
  id: string;
  document_id: string;
  version: number;
  title: string;
  blocks: Block[];
  created_by: string;
  created_at: string;
}

export interface ExportTask {
  id: string;
  type: 'pdf' | 'markdown' | 'zip';
  status: 'pending' | 'processing' | 'completed' | 'failed';
  file_name?: string;
  file_url?: string;
  error?: string;
  created_at: string;
  completed_at?: string;
  expires_at?: string;
}

export interface Invitation {
  id: string;
  team_id: string;
  token: string;
  expires_at: string;
  max_uses?: number;
  used_count: number;
  created_by: string;
  created_at: string;
}

export type TeamRole = 'admin' | 'editor' | 'viewer';

export type PermissionType = 'view' | 'edit' | 'comment' | 'manage';

export type SaveStatus = 'saved' | 'saving' | 'unsaved';

export type SearchScope = 'all' | 'created' | 'shared' | 'team';

export interface DocumentComment {
  id: string;
  document_id: string;
  comment_type: 'document' | 'block';
  block_id?: string;
  anchor_start_offset?: number;
  anchor_end_offset?: number;
  anchor_text?: string;
  parent_id?: string;
  depth: number;
  content: string;
  content_html?: string;
  is_resolved: boolean;
  resolved_by?: string;
  resolved_at?: string;
  created_by: string;
  creator: User;
  created_at: string;
  updated_at: string;
  replies?: DocumentComment[];
}

export interface DocumentTemplate {
  id: string;
  template_type: 'team' | 'public';
  team_id?: string;
  name: string;
  description?: string;
  category?: string;
  thumbnail_url?: string;
  source_document_id?: string;
  created_by: string;
  creator: User;
  created_at: string;
  updated_at: string;
}

export interface Notification {
  id: string;
  notification_type: 'mention' | 'comment_reply' | 'document_share' | 'permission_change' | 'document_deleted' | 'team_invite';
  user_id: string;
  document_id?: string;
  comment_id?: string;
  team_id?: string;
  title: string;
  content?: string;
  data?: any;
  action_url?: string;
  is_read: boolean;
  read_at?: string;
  created_at: string;
}

export interface DocumentVersion {
  id: string;
  document_id: string;
  version: number;
  summary?: string;
  operations_count?: number;
  is_merged?: boolean;
  created_by: string;
  creator: User;
  created_at: string;
}

export interface TeamAnalytics {
  overview: {
    total_documents: number;
    weekly_new_documents: number;
    active_members: number;
    total_edits: number;
  };
  charts: {
    daily_edits: { date: string; count: number }[];
    block_type_distribution: { type: string; count: number }[];
    top_contributors: { user_id: string; name: string; edit_count: number }[];
  };
  personal_stats: {
    created_documents: number;
    edits_in_30_days: number;
    received_comments: number;
    consecutive_edit_days: number;
  };
}
