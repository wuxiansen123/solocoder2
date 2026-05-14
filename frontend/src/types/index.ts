export interface User {
  id: string;
  email: string;
  name: string;
  isAdmin: boolean;
  avatarUrl?: string;
  createdAt?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export interface AuthResponse extends AuthTokens {
  user: User;
}

export interface DataSource {
  id: string;
  name: string;
  type: 'postgresql' | 'mysql' | 'clickhouse';
  host: string;
  port: number;
  database: string;
  username: string;
  connectionParams?: Record<string, unknown>;
  poolMax?: number;
  poolIdleTimeout?: number;
  isActive: boolean;
  lastTestAt?: string;
  createdAt: string;
  updatedAt: string;
}

export interface DataSourceFormData {
  name: string;
  type: 'postgresql' | 'mysql' | 'clickhouse';
  host: string;
  port: number;
  database: string;
  username: string;
  password: string;
  connectionParams?: Record<string, unknown>;
  poolMax?: number;
  poolIdleTimeout?: number;
}

export interface QueryResult {
  rows: Record<string, unknown>[];
  columns: string[];
  totalCount: number;
}

export interface ChartConfig {
  xField?: string;
  yField?: string;
  yFields?: string[];
  seriesField?: string;
  valueField?: string;
  categoryField?: string;
  smooth?: boolean;
  area?: boolean;
  stacked?: boolean;
  donut?: boolean;
  rose?: boolean;
  unit?: string;
  icon?: string;
}

export interface Chart {
  id: string;
  dashboardId: string;
  title: string;
  chartType: 'line' | 'bar' | 'pie' | 'area' | 'table' | 'metric' | 'trend';
  dataSourceId: string;
  sqlQuery: string;
  variableValues: Record<string, unknown>;
  fieldMapping: ChartConfig;
  chartConfig: Record<string, unknown>;
  fixedFilters: unknown[];
  linkFilters: unknown[];
  gridX: number;
  gridY: number;
  gridW: number;
  gridH: number;
  orderIndex: number;
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface Dashboard {
  id: string;
  title: string;
  description?: string;
  layout: unknown[];
  refreshInterval: number;
  isPublic: boolean;
  createdBy: string;
  teamId?: string;
  createdAt: string;
  updatedAt: string;
  charts?: Chart[];
  isOwner?: boolean;
}

export interface ChartData {
  chartId: string;
  data: Record<string, unknown>[];
  columns: string[];
  totalCount: number;
  fieldMapping?: ChartConfig;
  chartConfig?: Record<string, unknown>;
  chartType?: string;
  currentValue?: number;
  previousValue?: number;
  changeInfo?: {
    change: number;
    changePercent: number;
    isPositive: boolean;
  };
  fetchedAt?: string;
  error?: string;
}

export interface DashboardShare {
  id: string;
  dashboardId: string;
  shareToken: string;
  expiresAt?: string;
  allowedDomains?: string[];
  isActive: boolean;
  createdBy: string;
  createdAt: string;
  viewsCount: number;
  lastViewedAt?: string;
}

export interface DashboardPermission {
  id: string;
  dashboardId: string;
  userId?: string;
  teamId?: string;
  permissionLevel: 'viewer' | 'editor' | 'admin';
  user?: User;
  createdAt: string;
}

export type RefreshInterval = 10000 | 30000 | 60000 | 300000;

export const REFRESH_INTERVAL_OPTIONS: { label: string; value: RefreshInterval }[] = [
  { label: '10秒', value: 10000 },
  { label: '30秒', value: 30000 },
  { label: '1分钟', value: 60000 },
  { label: '5分钟', value: 300000 },
];

export const CHART_TYPES = [
  { type: 'line', label: '折线图', icon: 'LineChart' },
  { type: 'bar', label: '柱状图', icon: 'BarChart3' },
  { type: 'pie', label: '饼图', icon: 'PieChart' },
  { type: 'area', label: '面积图', icon: 'AreaChart' },
  { type: 'table', label: '数据表格', icon: 'Table' },
  { type: 'metric', label: '数值卡片', icon: 'Gauge' },
  { type: 'trend', label: '指标趋势图', icon: 'TrendingUp' },
] as const;
