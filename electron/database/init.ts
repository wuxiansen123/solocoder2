import Database from 'better-sqlite3';
import path from 'path';
import { app } from 'electron';
import fs from 'fs';

let db: Database.Database;

export function getDbPath(): string {
  const userData = app.getPath('userData');
  const dbDir = path.join(userData, 'finance-data');
  if (!fs.existsSync(dbDir)) {
    fs.mkdirSync(dbDir, { recursive: true });
  }
  return path.join(dbDir, 'finance.db');
}

export function getAttachmentsPath(): string {
  const userData = app.getPath('userData');
  const attachmentsDir = path.join(userData, 'attachments');
  if (!fs.existsSync(attachmentsDir)) {
    fs.mkdirSync(attachmentsDir, { recursive: true });
  }
  return attachmentsDir;
}

export function initDatabase(): void {
  const dbPath = getDbPath();
  db = new Database(dbPath);
  
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.pragma('busy_timeout = 5000');
  db.pragma('synchronous = NORMAL');
  db.pragma('cache_size = -20000');
  db.pragma('temp_store = MEMORY');
  db.pragma('mmap_size = 30000000000');
  
  createTables();
  migrateTables();
  insertInitialData();
}

export function withTransaction<T>(callback: (db: Database.Database) => T): T {
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = callback(db);
    db.exec('COMMIT');
    return result;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}

export async function createBackup(destination: string): Promise<void> {
  return new Promise((resolve, reject) => {
    try {
      db.backup(destination)
        .then(() => resolve())
        .catch(reject);
    } catch (error) {
      reject(error);
    }
  });
}

function createTables(): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS books (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      initial_balance INTEGER NOT NULL DEFAULT 0,
      cover_color TEXT NOT NULL DEFAULT '#3B82F6',
      cover_icon TEXT NOT NULL DEFAULT 'book',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('cash', 'bank', 'credit_card', 'alipay', 'wechat', 'investment')),
      initial_balance INTEGER NOT NULL DEFAULT 0,
      current_balance INTEGER NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'CNY',
      sort_order INTEGER NOT NULL DEFAULT 0,
      icon TEXT,
      is_hidden INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS categories (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id INTEGER,
      name TEXT NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
      icon TEXT,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
      category_id INTEGER NOT NULL,
      amount INTEGER NOT NULL,
      transaction_date TEXT NOT NULL,
      account_id INTEGER NOT NULL,
      tags TEXT,
      notes TEXT,
      attachment_path TEXT,
      attachments TEXT,
      original_currency TEXT DEFAULT 'CNY',
      original_amount INTEGER,
      transfer_pair_id TEXT,
      scheduled_transaction_id INTEGER,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id),
      FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS budgets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      amount INTEGER NOT NULL,
      carry_over_enabled INTEGER NOT NULL DEFAULT 0,
      carry_over_ratio INTEGER NOT NULL DEFAULT 0,
      carry_over_amount INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
      UNIQUE(book_id, category_id, month)
    );

    CREATE TABLE IF NOT EXISTS scheduled_transactions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      source_account_id INTEGER NOT NULL,
      target_account_id INTEGER,
      category_id INTEGER NOT NULL,
      type TEXT NOT NULL CHECK(type IN ('income', 'expense', 'transfer')),
      amount INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'CNY',
      description TEXT,
      period_type TEXT NOT NULL CHECK(period_type IN ('daily', 'weekly', 'monthly', 'yearly')),
      interval_value INTEGER NOT NULL DEFAULT 1,
      effective_date TEXT NOT NULL,
      end_type TEXT NOT NULL CHECK(end_type IN ('never', 'after_count', 'until_date')),
      end_value TEXT,
      next_run_date TEXT NOT NULL,
      reminder_days INTEGER DEFAULT 0,
      last_run_date TEXT,
      run_count INTEGER NOT NULL DEFAULT 0,
      status TEXT NOT NULL DEFAULT 'active' CHECK(status IN ('active', 'paused', 'completed')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (source_account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (target_account_id) REFERENCES accounts(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id)
    );

    CREATE TABLE IF NOT EXISTS tags (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#6B7280',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      UNIQUE(book_id, name)
    );

    CREATE TABLE IF NOT EXISTS backup_settings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      webdav_url TEXT,
      webdav_username TEXT,
      webdav_password_encrypted TEXT,
      backup_path TEXT DEFAULT '/FinanceBackup',
      encryption_password TEXT,
      full_backup_interval INTEGER DEFAULT 7,
      incremental_backup_interval INTEGER DEFAULT 1,
      last_full_backup TEXT,
      last_incremental_backup TEXT,
      enabled INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS budget_alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      book_id INTEGER NOT NULL,
      category_id INTEGER NOT NULL,
      month TEXT NOT NULL,
      alert_type TEXT NOT NULL CHECK(alert_type IN ('warning', 'critical')),
      threshold INTEGER NOT NULL,
      triggered INTEGER NOT NULL DEFAULT 0,
      triggered_at TEXT,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (book_id) REFERENCES books(id) ON DELETE CASCADE,
      FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE,
      UNIQUE(book_id, category_id, month, alert_type)
    );

    CREATE INDEX IF NOT EXISTS idx_transactions_book_date_type ON transactions(book_id, transaction_date, type);
    CREATE INDEX IF NOT EXISTS idx_transactions_book_category ON transactions(book_id, category_id);
    CREATE INDEX IF NOT EXISTS idx_transactions_account_date ON transactions(account_id, transaction_date);
    CREATE INDEX IF NOT EXISTS idx_accounts_book ON accounts(book_id);
    CREATE INDEX IF NOT EXISTS idx_budgets_book_month ON budgets(book_id, month);
    CREATE INDEX IF NOT EXISTS idx_scheduled_next_run ON scheduled_transactions(next_run_date, status);
    CREATE INDEX IF NOT EXISTS idx_scheduled_book ON scheduled_transactions(book_id);
    
    CREATE VIRTUAL TABLE IF NOT EXISTS transactions_fts USING fts5(notes, content='transactions', content_rowid='id');
    
    CREATE TRIGGER IF NOT EXISTS transactions_ai AFTER INSERT ON transactions BEGIN
      INSERT INTO transactions_fts(rowid, notes) VALUES (new.id, new.notes);
    END;
    
    CREATE TRIGGER IF NOT EXISTS transactions_ad AFTER DELETE ON transactions BEGIN
      INSERT INTO transactions_fts(transactions_fts, rowid, notes) VALUES('delete', old.id, old.notes);
    END;
    
    CREATE TRIGGER IF NOT EXISTS transactions_au AFTER UPDATE ON transactions BEGIN
      INSERT INTO transactions_fts(transactions_fts, rowid, notes) VALUES('delete', old.id, old.notes);
      INSERT INTO transactions_fts(rowid, notes) VALUES (new.id, new.notes);
    END;
  `);
}

function migrateTables(): void {
  const columns = db.prepare("PRAGMA table_info(transactions)").all() as any[];
  const colNames = columns.map(c => c.name);
  
  if (!colNames.includes('attachments')) {
    db.exec(`ALTER TABLE transactions ADD COLUMN attachments TEXT`);
  }
  if (!colNames.includes('original_currency')) {
    db.exec(`ALTER TABLE transactions ADD COLUMN original_currency TEXT DEFAULT 'CNY'`);
  }
  if (!colNames.includes('original_amount')) {
    db.exec(`ALTER TABLE transactions ADD COLUMN original_amount INTEGER`);
  }
  if (!colNames.includes('scheduled_transaction_id')) {
    db.exec(`ALTER TABLE transactions ADD COLUMN scheduled_transaction_id INTEGER`);
  }

  const budgetColumns = db.prepare("PRAGMA table_info(budgets)").all() as any[];
  const budgetColNames = budgetColumns.map(c => c.name);
  
  if (!budgetColNames.includes('carry_over_enabled')) {
    db.exec(`ALTER TABLE budgets ADD COLUMN carry_over_enabled INTEGER NOT NULL DEFAULT 0`);
  }
  if (!budgetColNames.includes('carry_over_ratio')) {
    db.exec(`ALTER TABLE budgets ADD COLUMN carry_over_ratio INTEGER NOT NULL DEFAULT 0`);
  }
  if (!budgetColNames.includes('carry_over_amount')) {
    db.exec(`ALTER TABLE budgets ADD COLUMN carry_over_amount INTEGER NOT NULL DEFAULT 0`);
  }
}

function insertInitialData(): void {
  const bookCount = db.prepare('SELECT COUNT(*) as count FROM books').get() as { count: number };
  if (bookCount.count === 0) {
    const insertBook = db.prepare(`
      INSERT INTO books (name, currency, initial_balance, cover_color, cover_icon)
      VALUES (?, ?, ?, ?, ?)
    `);
    const result = insertBook.run('我的账本', 'CNY', 0, '#3B82F6', 'wallet');
    const defaultBookId = result.lastInsertRowid;

    const insertAccount = db.prepare(`
      INSERT INTO accounts (book_id, name, type, initial_balance, current_balance, icon, currency)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const accounts = [
      [defaultBookId, '现金', 'cash', 0, 0, 'money', 'CNY'],
      [defaultBookId, '银行卡', 'bank', 0, 0, 'credit-card', 'CNY'],
      [defaultBookId, '支付宝', 'alipay', 0, 0, 'smartphone', 'CNY'],
      [defaultBookId, '微信支付', 'wechat', 0, 0, 'message-circle', 'CNY']
    ];
    accounts.forEach(acc => insertAccount.run(...acc));

    const insertCategory = db.prepare(`
      INSERT INTO categories (parent_id, name, type, icon, sort_order)
      VALUES (?, ?, ?, ?, ?)
    `);

    const incomeCategories = [
      [null, '工资薪水', 'income', 'briefcase', 1],
      [null, '投资收益', 'income', 'trending-up', 2],
      [null, '兼职收入', 'income', 'briefcase', 3],
      [null, '礼金收入', 'income', 'gift', 4],
      [null, '其他收入', 'income', 'more-horizontal', 5]
    ];

    const expenseCategories = [
      [null, '餐饮美食', 'expense', 'coffee', 1],
      [null, '交通出行', 'expense', 'car', 2],
      [null, '购物消费', 'expense', 'shopping-bag', 3],
      [null, '居住支出', 'expense', 'home', 4],
      [null, '娱乐休闲', 'expense', 'gamepad-2', 5],
      [null, '医疗健康', 'expense', 'heart', 6],
      [null, '教育学习', 'expense', 'book-open', 7],
      [null, '人情往来', 'expense', 'users', 8],
      [null, '其他支出', 'expense', 'more-horizontal', 9]
    ];

    const subCategories: (number | string | null)[][] = [
      [1, '早午餐', 'expense', 'sunrise', 1],
      [1, '晚餐', 'expense', 'moon', 2],
      [1, '外卖', 'expense', 'package', 3],
      [2, '公交地铁', 'expense', 'bus', 1],
      [2, '打车', 'expense', 'taxi', 2],
      [2, '油费', 'expense', 'fuel', 3],
      [3, '衣服鞋帽', 'expense', 'shirt', 1],
      [3, '数码产品', 'expense', 'smartphone', 2],
      [3, '日用品', 'expense', 'shopping-cart', 3]
    ];

    incomeCategories.forEach(cat => insertCategory.run(...cat));
    expenseCategories.forEach(cat => insertCategory.run(...cat));
    subCategories.forEach(cat => insertCategory.run(...cat));
    
    const transferCatId = db.prepare('SELECT id FROM categories WHERE name = ?').get('转账');
    if (!transferCatId) {
      insertCategory.run(null, '转账', 'transfer', 'arrow-left-right', 10);
    }
  }
}

export { db };
