export interface Book {
  id: number;
  name: string;
  currency: string;
  initial_balance: number;
  cover_color: string;
  cover_icon: string;
  created_at: string;
  updated_at: string;
}

export interface Account {
  id: number;
  book_id: number;
  name: string;
  type: 'cash' | 'bank' | 'credit_card' | 'alipay' | 'wechat' | 'investment';
  initial_balance: number;
  current_balance: number;
  currency: string;
  sort_order: number;
  icon: string;
  is_hidden: number;
  created_at: string;
  updated_at: string;
}

export interface Category {
  id: number;
  parent_id: number | null;
  name: string;
  type: 'income' | 'expense' | 'transfer';
  icon: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface Attachment {
  id: string;
  filename: string;
  originalName: string;
  size: number;
  mimeType: string;
  uploadedAt: string;
}

export interface Transaction {
  id: number;
  book_id: number;
  type: 'income' | 'expense' | 'transfer';
  category_id: number;
  amount: number;
  original_currency: string;
  original_amount: number;
  transaction_date: string;
  account_id: number;
  tags: string | null;
  notes: string | null;
  attachments: string | Attachment[] | null;
  attachment_path: string | null;
  transfer_pair_id: string | null;
  scheduled_transaction_id: number | null;
  created_at: string;
  updated_at: string;
  category_name?: string;
  category_icon?: string;
  account_name?: string;
}

export interface Budget {
  id: number;
  book_id: number;
  category_id: number;
  month: string;
  amount: number;
  carry_over_enabled: number;
  carry_over_ratio: number;
  carry_over_amount: number;
  created_at: string;
  updated_at: string;
  category_name?: string;
  category_icon?: string;
  spent?: number;
}

export interface ScheduledTransaction {
  id: number;
  book_id: number;
  source_account_id: number;
  target_account_id: number | null;
  category_id: number;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  currency: string;
  description: string;
  period_type: 'daily' | 'weekly' | 'monthly' | 'yearly';
  interval_value: number;
  effective_date: string;
  end_type: 'never' | 'after_count' | 'until_date';
  end_value: string | null;
  next_run_date: string;
  reminder_days: number;
  last_run_date: string | null;
  run_count: number;
  status: 'active' | 'paused' | 'completed';
  created_at: string;
  updated_at: string;
  category_name?: string;
  account_name?: string;
}

export interface BackupSettings {
  id: number;
  webdav_url: string;
  webdav_username: string;
  webdav_password: string;
  backup_path: string;
  encryption_password: string;
  full_backup_interval: number;
  incremental_backup_interval: number;
  last_full_backup: string | null;
  last_incremental_backup: string | null;
  enabled: number;
  created_at: string;
  updated_at: string;
}

export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  error?: string;
}

export interface MonthlyStats {
  month: string;
  income: number;
  expense: number;
}

export interface CategorySummary {
  category_id: number;
  category_name: string;
  category_icon: string;
  total: number;
}

export interface MonthlyTotals {
  total_income: number;
  total_expense: number;
}

export interface Currency {
  code: string;
  name: string;
  symbol: string;
}
