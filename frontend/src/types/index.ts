export interface Ticket {
  id: string;
  ticketNumber: string;
  title: string;
  description?: string;
  customerName?: string;
  customerEmail?: string;
  customerPhone?: string;
  sourceChannel: string;
  categoryId?: string;
  priority: 'low' | 'medium' | 'high' | 'urgent';
  status: 'new' | 'unassigned' | 'in_progress' | 'waiting_on_customer' | 'resolved' | 'closed';
  assigneeId?: string;
  assignee?: User;
  category?: TicketCategory;
  slaStatus: 'within' | 'warning' | 'breached';
  firstResponseTime?: string;
  resolutionTime?: string;
  satisfactionScore?: number;
  createdAt: string;
  updatedAt: string;
  activities?: TicketActivity[];
}

export interface TicketActivity {
  id: string;
  ticketId: string;
  activityType: string;
  actorId?: string;
  actor?: User;
  oldValue?: string;
  newValue?: string;
  description?: string;
  metadata?: Record<string, any>;
  createdAt: string;
}

export interface TicketCategory {
  id: string;
  name: string;
  parentId?: string;
  description?: string;
  sortOrder: number;
}

export interface User {
  id: string;
  username: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
}

export interface KnowledgeArticle {
  id: string;
  title: string;
  content: string;
  categoryId?: string;
  category?: KnowledgeCategory;
  tags: string[];
  status: 'draft' | 'published' | 'archived';
  viewCount: number;
  helpfulCount: number;
  notHelpfulCount: number;
  authorId?: string;
  author?: User;
  createdAt: string;
  updatedAt: string;
}

export interface KnowledgeCategory {
  id: string;
  name: string;
  parentId?: string;
  description?: string;
  sortOrder: number;
  children?: KnowledgeCategory[];
}

export interface Notification {
  id: string;
  recipientId: string;
  notificationType: string;
  title: string;
  content?: string;
  ticketId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface DashboardStats {
  todayTickets: number;
  pendingTickets: number;
  avgFirstResponseTime: number;
  avgResolutionTime: number;
  slaComplianceRate: number;
  avgSatisfactionScore: number;
}

export interface TrendData {
  date: string;
  created: number;
  resolved: number;
}

export interface AgentPerformance {
  agentId: string;
  agentName: string;
  ticketsHandled: number;
  avgFirstResponseTime: number;
  avgResolutionTime: number;
  avgSatisfactionScore: number;
}

export interface ReplyRecommendation {
  id: string;
  sourceTicketId: string;
  targetTicketId: string;
  contentSummary: string;
  similarityScore: number;
  status: 'suggested' | 'accepted' | 'rejected';
  createdAt: string;
}

export interface ConditionGroup {
  logic: 'AND' | 'OR';
  conditions: Array<{
    field: string;
    operator: 'equals' | 'contains' | 'greater_than' | 'less_than' | 'in';
    value: any;
  }>;
  groups?: ConditionGroup[];
}

export interface Action {
  action: 'update_field' | 'assign' | 'auto_reply' | 'webhook' | 'create_sub_ticket' | 'send_email';
  params: Record<string, any>;
}

export interface AutomationRule {
  id: string;
  name: string;
  description?: string;
  triggerPoint: string;
  conditionGroups: ConditionGroup[];
  actions: Action[];
  priority: number;
  isEnabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerTag {
  id: string;
  name: string;
  color: string;
}

export interface Customer {
  id: string;
  name?: string;
  email?: string;
  phone?: string;
  company?: string;
  tags: CustomerTag[];
  totalTickets: number;
  avgSatisfactionScore?: number;
  avgResponseTime?: number;
  recentTickets: Ticket[];
}

export interface QualityScore {
  id: string;
  ticketId: string;
  agentId?: string;
  responseSpeed: number;
  resolutionEfficiency: number;
  responseQuality: number;
  satisfaction: number;
  totalScore: number;
  evaluatedAt: string;
}

export interface QualityReportItem {
  agentId: string;
  agentName: string;
  totalTickets: number;
  avgQualityScore: number;
  responseSpeedRate: number;
  resolutionEfficiencyRate: number;
  responseQualityRate: number;
  satisfactionRate: number;
}
