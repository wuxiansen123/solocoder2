import { ipcMain } from 'electron';
import { db, withTransaction, createBackup } from './init';
import { CURRENCIES, getExchangeRates, convertCurrency } from '../services/exchangeRate';
import { createFullBackup, createIncrementalBackup, restoreFromBackup, getBackupSettings, saveBackupSettings } from '../services/backup';
import { saveAttachment, getAttachmentBuffer, deleteAttachment, deleteAllAttachments } from '../services/attachments';

class PromiseQueue {
  private queue: (() => Promise<any>)[] = [];
  private processing = false;
  private maxConcurrent = 1;

  async add<T>(fn: () => Promise<T>): Promise<T> {
    return new Promise((resolve, reject) => {
      this.queue.push(async () => {
        try {
          resolve(await fn());
        } catch (error) {
          reject(error);
        }
      });
      this.process();
    });
  }

  private async process(): Promise<void> {
    if (this.processing || this.queue.length === 0) return;
    
    this.processing = true;
    const fn = this.queue.shift()!;
    
    try {
      await fn();
    } finally {
      this.processing = false;
      this.process();
    }
  }
}

const dbQueue = new PromiseQueue();

function wrapError<T>(fn: () => T): { success: boolean; data?: T; error?: string } {
  try {
    return { success: true, data: fn() };
  } catch (error) {
    return { success: false, error: (error as Error).message };
  }
}

export function setupDatabaseHandlers(): void {
  ipcMain.handle('books:getAll', () => {
    return wrapError(() => {
      return db.prepare('SELECT * FROM books ORDER BY created_at DESC').all();
    });
  });

  ipcMain.handle('books:getById', (_, id: number) => {
    return wrapError(() => {
      return db.prepare('SELECT * FROM books WHERE id = ?').get(id);
    });
  });

  ipcMain.handle('books:create', (_, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        INSERT INTO books (name, currency, initial_balance, cover_color, cover_icon)
        VALUES (?, ?, ?, ?, ?)
      `);
      const result = stmt.run(data.name, data.currency || 'CNY', data.initial_balance || 0, data.cover_color || '#3B82F6', data.cover_icon || 'book');
      return { id: result.lastInsertRowid };
    });
  });

  ipcMain.handle('books:update', (_, id: number, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        UPDATE books SET name = ?, currency = ?, cover_color = ?, cover_icon = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);
      stmt.run(data.name, data.currency, data.cover_color, data.cover_icon, id);
      return { updated: true };
    });
  });

  ipcMain.handle('books:delete', (_, id: number) => {
    return wrapError(() => {
      db.prepare('DELETE FROM books WHERE id = ?').run(id);
      return { deleted: true };
    });
  });

  ipcMain.handle('accounts:getAll', (_, bookId: number) => {
    return wrapError(() => {
      return db.prepare('SELECT * FROM accounts WHERE book_id = ? ORDER BY sort_order, id').all(bookId);
    });
  });

  ipcMain.handle('accounts:getById', (_, id: number) => {
    return wrapError(() => {
      return db.prepare('SELECT * FROM accounts WHERE id = ?').get(id);
    });
  });

  ipcMain.handle('accounts:create', (_, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        INSERT INTO accounts (book_id, name, type, initial_balance, current_balance, currency, icon)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(data.book_id, data.name, data.type, data.initial_balance || 0, data.initial_balance || 0, data.currency || 'CNY', data.icon);
      return { id: result.lastInsertRowid };
    });
  });

  ipcMain.handle('accounts:update', (_, id: number, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        UPDATE accounts SET name = ?, type = ?, icon = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);
      stmt.run(data.name, data.type, data.icon, id);
      recalculateAccountBalance(id);
      return { updated: true };
    });
  });

  ipcMain.handle('accounts:delete', (_, id: number) => {
    return wrapError(() => {
      db.prepare('DELETE FROM accounts WHERE id = ?').run(id);
      return { deleted: true };
    });
  });

  ipcMain.handle('accounts:transfer', (_, data: any) => {
    return wrapError(() => {
      const transferPairId = `transfer_${Date.now()}`;
      const transferCat = db.prepare("SELECT id FROM categories WHERE type = 'transfer' LIMIT 1").get() as any;
      const categoryId = transferCat?.id || 1;

      const insertTransaction = db.prepare(`
        INSERT INTO transactions (book_id, type, category_id, amount, transaction_date, account_id, notes, transfer_pair_id)
        VALUES (?, 'transfer', ?, ?, ?, ?, ?)
      `);

      insertTransaction.run(data.book_id, categoryId, -data.amount, data.date, data.from_account_id, data.notes, transferPairId);
      insertTransaction.run(data.book_id, categoryId, data.amount, data.date, data.to_account_id, data.notes, transferPairId);

      recalculateAccountBalance(data.from_account_id);
      recalculateAccountBalance(data.to_account_id);

      return { success: true, transferPairId };
    });
  });

  ipcMain.handle('categories:getAll', (_, type?: string) => {
    return wrapError(() => {
      let sql = 'SELECT * FROM categories';
      const params: any[] = [];
      if (type) {
        sql += ' WHERE type = ?';
        params.push(type);
      }
      sql += ' ORDER BY parent_id, sort_order, id';
      return db.prepare(sql).all(...params);
    });
  });

  ipcMain.handle('transactions:getAll', (_, filters: any) => {
    return dbQueue.add(() => wrapError(() => {
      let sql = `
        SELECT t.*, c.name as category_name, c.icon as category_icon, a.name as account_name
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN accounts a ON t.account_id = a.id
        WHERE t.book_id = ?
      `;
      const params: any[] = [filters.book_id];

      if (filters.start_date) {
        sql += ' AND t.transaction_date >= ?';
        params.push(filters.start_date);
      }
      if (filters.end_date) {
        sql += ' AND t.transaction_date <= ?';
        params.push(filters.end_date);
      }
      if (filters.category_id) {
        sql += ' AND t.category_id = ?';
        params.push(filters.category_id);
      }
      if (filters.account_id) {
        sql += ' AND t.account_id = ?';
        params.push(filters.account_id);
      }
      if (filters.search) {
        sql += ` AND t.id IN (SELECT rowid FROM transactions_fts WHERE transactions_fts MATCH ?)`;
        params.push(filters.search);
      }
      if (filters.type && filters.type !== 'all') {
        sql += ' AND t.type = ?';
        params.push(filters.type);
      }

      sql += ' ORDER BY t.transaction_date DESC, t.id DESC';

      if (filters.limit) {
        sql += ' LIMIT ? OFFSET ?';
        params.push(filters.limit, filters.offset || 0);
      }

      return db.prepare(sql).all(...params);
    }));
  });

  ipcMain.handle('transactions:getMonthlyGrouped', (_, bookId: number, yearMonth?: string) => {
    return dbQueue.add(() => wrapError(() => {
      let whereClause = 'WHERE t.book_id = ?';
      const params: any[] = [bookId];
      
      if (yearMonth) {
        whereClause += ' AND strftime(\'%Y-%m\', t.transaction_date) = ?';
        params.push(yearMonth);
      }

      const sql = `
        WITH monthly_stats AS (
          SELECT 
            strftime('%Y-%m', t.transaction_date) as month,
            COUNT(*) as transaction_count,
            SUM(CASE WHEN t.type = 'income' THEN ABS(t.amount) ELSE 0 END) as monthly_income,
            SUM(CASE WHEN t.type = 'expense' THEN ABS(t.amount) ELSE 0 END) as monthly_expense
          FROM transactions t
          ${whereClause}
          GROUP BY strftime('%Y-%m', t.transaction_date)
        ),
        running_balance AS (
          SELECT 
            month,
            transaction_count,
            monthly_income,
            monthly_expense,
            SUM(monthly_income - monthly_expense) OVER (ORDER BY month ROWS UNBOUNDED PRECEDING) as cumulative_balance
          FROM monthly_stats
        )
        SELECT * FROM running_balance ORDER BY month DESC
      `;

      return db.prepare(sql).all(...params);
    }));
  });

  ipcMain.handle('transactions:getBatch', (_, requests: any[]) => {
    return dbQueue.add(() => wrapError(() => {
      const results: any = {};
      requests.forEach((req: any) => {
        const { id, filters } = req;
        let sql = `
          SELECT t.*, c.name as category_name, c.icon as category_icon, a.name as account_name
          FROM transactions t
          LEFT JOIN categories c ON t.category_id = c.id
          LEFT JOIN accounts a ON t.account_id = a.id
          WHERE t.book_id = ?
        `;
        const params: any[] = [filters.book_id];

        if (filters.start_date) {
          sql += ' AND t.transaction_date >= ?';
          params.push(filters.start_date);
        }
        if (filters.end_date) {
          sql += ' AND t.transaction_date <= ?';
          params.push(filters.end_date);
        }
        if (filters.category_id) {
          sql += ' AND t.category_id = ?';
          params.push(filters.category_id);
        }
        if (filters.account_id) {
          sql += ' AND t.account_id = ?';
          params.push(filters.account_id);
        }
        if (filters.search) {
          sql += ` AND t.id IN (SELECT rowid FROM transactions_fts WHERE transactions_fts MATCH ?)`;
          params.push(filters.search);
        }
        if (filters.type && filters.type !== 'all') {
          sql += ' AND t.type = ?';
          params.push(filters.type);
        }

        sql += ' ORDER BY t.transaction_date DESC, t.id DESC';
        
        if (filters.limit) {
          sql += ' LIMIT ? OFFSET ?';
          params.push(filters.limit, filters.offset || 0);
        }

        results[id] = db.prepare(sql).all(...params);
      });
      return results;
    }));
  });

  ipcMain.handle('transactions:count', (_, filters: any) => {
    return dbQueue.add(() => wrapError(() => {
      let sql = 'SELECT COUNT(*) as count FROM transactions t WHERE t.book_id = ?';
      const params: any[] = [filters.book_id];

      if (filters.start_date) {
        sql += ' AND t.transaction_date >= ?';
        params.push(filters.start_date);
      }
      if (filters.end_date) {
        sql += ' AND t.transaction_date <= ?';
        params.push(filters.end_date);
      }
      if (filters.category_id) {
        sql += ' AND t.category_id = ?';
        params.push(filters.category_id);
      }
      if (filters.account_id) {
        sql += ' AND t.account_id = ?';
        params.push(filters.account_id);
      }
      if (filters.search) {
        sql += ` AND t.id IN (SELECT rowid FROM transactions_fts WHERE transactions_fts MATCH ?)`;
        params.push(filters.search);
      }
      if (filters.type && filters.type !== 'all') {
        sql += ' AND t.type = ?';
        params.push(filters.type);
      }

      return db.prepare(sql).get(...params);
    }));
  });

  ipcMain.handle('transactions:getById', (_, id: number) => {
    return wrapError(() => {
      return db.prepare(`
        SELECT t.*, c.name as category_name, a.name as account_name
        FROM transactions t
        LEFT JOIN categories c ON t.category_id = c.id
        LEFT JOIN accounts a ON t.account_id = a.id
        WHERE t.id = ?
      `).get(id);
    });
  });

  ipcMain.handle('transactions:create', (_, data: any) => {
    return dbQueue.add(() => wrapError(() => {
      const stmt = db.prepare(`
        INSERT INTO transactions (book_id, type, category_id, amount, transaction_date, account_id, tags, notes, attachments, original_currency, original_amount)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const amount = data.type === 'expense' ? -Math.abs(data.amount) : Math.abs(data.amount);
      const originalAmount = data.original_amount || Math.abs(data.amount);
      const result = stmt.run(
        data.book_id,
        data.type,
        data.category_id,
        amount,
        data.transaction_date,
        data.account_id,
        data.tags ? JSON.stringify(data.tags) : null,
        data.notes || null,
        data.attachments ? JSON.stringify(data.attachments) : null,
        data.original_currency || 'CNY',
        originalAmount
      );
      recalculateAccountBalance(data.account_id);
      return { id: result.lastInsertRowid };
    }));
  });

  ipcMain.handle('transactions:batchCreate', (_, transactions: any[]) => {
    return dbQueue.add(() => wrapError(() => {
      return withTransaction((txDb) => {
        const stmt = txDb.prepare(`
          INSERT INTO transactions (book_id, type, category_id, amount, transaction_date, account_id, tags, notes, attachments, original_currency, original_amount, scheduled_transaction_id)
          VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `);
        
        const accountIds = new Set<number>();
        const ids: number[] = [];
        
        transactions.forEach((data: any) => {
          const amount = data.type === 'expense' ? -Math.abs(data.amount) : Math.abs(data.amount);
          const originalAmount = data.original_amount || Math.abs(data.amount);
          const result = stmt.run(
            data.book_id,
            data.type,
            data.category_id,
            amount,
            data.transaction_date,
            data.account_id,
            data.tags ? JSON.stringify(data.tags) : null,
            data.notes || null,
            data.attachments ? JSON.stringify(data.attachments) : null,
            data.original_currency || 'CNY',
            originalAmount,
            data.scheduled_transaction_id || null
          );
          ids.push(result.lastInsertRowid as number);
          accountIds.add(data.account_id);
        });
        
        accountIds.forEach(accountId => recalculateAccountBalance(accountId));
        return { ids, count: transactions.length };
      });
    }));
  });

  ipcMain.handle('transactions:update', (_, id: number, data: any) => {
    return wrapError(() => {
      const oldTx = db.prepare('SELECT account_id FROM transactions WHERE id = ?').get(id) as any;

      const stmt = db.prepare(`
        UPDATE transactions SET 
          type = ?, category_id = ?, amount = ?, transaction_date = ?, 
          account_id = ?, tags = ?, notes = ?, attachments = ?,
          original_currency = ?, original_amount = ?,
          updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);
      const amount = data.type === 'expense' ? -Math.abs(data.amount) : Math.abs(data.amount);
      const originalAmount = data.original_amount || Math.abs(data.amount);
      stmt.run(
        data.type,
        data.category_id,
        amount,
        data.transaction_date,
        data.account_id,
        data.tags ? JSON.stringify(data.tags) : null,
        data.notes || null,
        data.attachments ? JSON.stringify(data.attachments) : null,
        data.original_currency || 'CNY',
        originalAmount,
        id
      );

      if (oldTx.account_id !== data.account_id) {
        recalculateAccountBalance(oldTx.account_id);
      }
      recalculateAccountBalance(data.account_id);

      return { updated: true };
    });
  });

  ipcMain.handle('transactions:delete', (_, id: number) => {
    return wrapError(() => {
      const tx = db.prepare('SELECT account_id, transfer_pair_id FROM transactions WHERE id = ?').get(id) as any;

      if (tx.transfer_pair_id) {
        const relatedTxs = db.prepare('SELECT id, account_id FROM transactions WHERE transfer_pair_id = ?').all(tx.transfer_pair_id) as any[];
        relatedTxs.forEach((t: any) => {
          deleteAllAttachments(t.id);
          db.prepare('DELETE FROM transactions WHERE id = ?').run(t.id);
          recalculateAccountBalance(t.account_id);
        });
      } else {
        deleteAllAttachments(id);
        db.prepare('DELETE FROM transactions WHERE id = ?').run(id);
        recalculateAccountBalance(tx.account_id);
      }

      return { deleted: true };
    });
  });

  ipcMain.handle('budgets:getAll', (_, bookId: number, month: string) => {
    return wrapError(() => {
      return db.prepare(`
        SELECT b.*, c.name as category_name, c.icon as category_icon,
          COALESCE(SUM(ABS(t.amount)), 0) as spent
        FROM budgets b
        JOIN categories c ON b.category_id = c.id
        LEFT JOIN transactions t ON t.category_id = c.id 
          AND t.book_id = b.book_id 
          AND t.type = 'expense'
          AND strftime('%Y-%m', t.transaction_date) = b.month
        WHERE b.book_id = ? AND b.month = ?
        GROUP BY b.id, c.name, c.icon
      `).all(bookId, month);
    });
  });

  ipcMain.handle('budgets:create', (_, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        INSERT INTO budgets (book_id, category_id, month, amount, carry_over_enabled, carry_over_ratio)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        data.book_id,
        data.category_id,
        data.month,
        data.amount,
        data.carry_over_enabled ? 1 : 0,
        data.carry_over_ratio || 0
      );
      return { id: result.lastInsertRowid };
    });
  });

  ipcMain.handle('budgets:update', (_, id: number, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        UPDATE budgets SET amount = ?, carry_over_enabled = ?, carry_over_ratio = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);
      stmt.run(data.amount, data.carry_over_enabled ? 1 : 0, data.carry_over_ratio || 0, id);
      return { updated: true };
    });
  });

  ipcMain.handle('budgets:delete', (_, id: number) => {
    return wrapError(() => {
      db.prepare('DELETE FROM budgets WHERE id = ?').run(id);
      return { deleted: true };
    });
  });

  ipcMain.handle('scheduled_transactions:getAll', (_, bookId: number) => {
    return wrapError(() => {
      return db.prepare(`
        SELECT st.*, c.name as category_name, a.name as account_name
        FROM scheduled_transactions st
        LEFT JOIN categories c ON st.category_id = c.id
        LEFT JOIN accounts a ON st.source_account_id = a.id
        WHERE st.book_id = ?
        ORDER BY st.next_run_date ASC
      `).all(bookId);
    });
  });

  ipcMain.handle('scheduled_transactions:create', (_, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        INSERT INTO scheduled_transactions (
          book_id, source_account_id, target_account_id, category_id, type,
          amount, currency, description, period_type, interval_value,
          effective_date, end_type, end_value, next_run_date, reminder_days, status
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      const result = stmt.run(
        data.book_id,
        data.source_account_id,
        data.target_account_id || null,
        data.category_id,
        data.type,
        data.amount,
        data.currency || 'CNY',
        data.description,
        data.period_type,
        data.interval_value || 1,
        data.effective_date,
        data.end_type,
        data.end_value || null,
        data.next_run_date,
        data.reminder_days || 0,
        'active'
      );
      return { id: result.lastInsertRowid };
    });
  });

  ipcMain.handle('scheduled_transactions:update', (_, id: number, data: any) => {
    return wrapError(() => {
      const stmt = db.prepare(`
        UPDATE scheduled_transactions SET
          source_account_id = ?, target_account_id = ?, category_id = ?, type = ?,
          amount = ?, currency = ?, description = ?, period_type = ?, interval_value = ?,
          effective_date = ?, end_type = ?, end_value = ?, next_run_date = ?,
          reminder_days = ?, status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);
      stmt.run(
        data.source_account_id,
        data.target_account_id || null,
        data.category_id,
        data.type,
        data.amount,
        data.currency || 'CNY',
        data.description,
        data.period_type,
        data.interval_value || 1,
        data.effective_date,
        data.end_type,
        data.end_value || null,
        data.next_run_date,
        data.reminder_days || 0,
        data.status || 'active',
        id
      );
      return { updated: true };
    });
  });

  ipcMain.handle('scheduled_transactions:delete', (_, id: number) => {
    return wrapError(() => {
      db.prepare('DELETE FROM scheduled_transactions WHERE id = ?').run(id);
      return { deleted: true };
    });
  });

  ipcMain.handle('exchange_rates:get', async () => {
    try {
      const rates = await getExchangeRates();
      return { success: true, data: rates };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('exchange_rates:convert', async (_, amount: number, from: string, to: string) => {
    try {
      const result = await convertCurrency(amount, from, to);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('currencies:getAll', () => {
    return { success: true, data: CURRENCIES };
  });

  ipcMain.handle('backup:full', async (_, password?: string) => {
    try {
      const result = await createFullBackup(password);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('backup:incremental', async (_, password?: string) => {
    try {
      const result = await createIncrementalBackup(password);
      return { success: true, data: result };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('backup:restore', async (_, backupFile: string, password?: string) => {
    try {
      await restoreFromBackup(backupFile, password);
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('backup:settings:get', () => {
    return wrapError(() => getBackupSettings());
  });

  ipcMain.handle('backup:settings:save', (_, settings: any) => {
    try {
      saveBackupSettings(settings);
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('attachment:save', async (_, transactionId: number, fileData: string, originalName: string, mimeType: string) => {
    try {
      const buffer = Buffer.from(fileData, 'base64');
      const attachment = saveAttachment(transactionId, buffer, originalName, mimeType);
      return { success: true, data: attachment };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('attachment:get', (_, transactionId: number, filename: string) => {
    try {
      const buffer = getAttachmentBuffer(transactionId, filename);
      return { success: true, data: buffer?.toString('base64') };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });

  ipcMain.handle('attachment:delete', (_, transactionId: number, filename: string) => {
    try {
      deleteAttachment(transactionId, filename);
      return { success: true };
    } catch (error) {
      return { success: false, error: (error as Error).message };
    }
  });
}

function recalculateAccountBalance(accountId: number): void {
  const result = db.prepare(`
    SELECT 
      a.initial_balance,
      COALESCE(SUM(t.amount), 0) as transaction_sum
    FROM accounts a
    LEFT JOIN transactions t ON t.account_id = a.id
    WHERE a.id = ?
  `).get(accountId) as any;

  const newBalance = result.initial_balance + result.transaction_sum;

  db.prepare('UPDATE accounts SET current_balance = ? WHERE id = ?').run(newBalance, accountId);
}
