import { Notification } from 'electron';
import { db, withTransaction } from '../database/init';
import dayjs from 'dayjs';

function calculateNextRunDate(
  currentDate: string,
  periodType: 'daily' | 'weekly' | 'monthly' | 'yearly',
  intervalValue: number
): string {
  const date = dayjs(currentDate);
  switch (periodType) {
    case 'daily':
      return date.add(intervalValue, 'day').format('YYYY-MM-DD');
    case 'weekly':
      return date.add(intervalValue, 'week').format('YYYY-MM-DD');
    case 'monthly':
      return date.add(intervalValue, 'month').format('YYYY-MM-DD');
    case 'yearly':
      return date.add(intervalValue, 'year').format('YYYY-MM-DD');
    default:
      return date.add(1, 'month').format('YYYY-MM-DD');
  }
}

export async function runScheduledTransactions(): Promise<void> {
  try {
    const today = dayjs().format('YYYY-MM-DD');
    
    const scheduledTransactions = db.prepare(`
      SELECT * FROM scheduled_transactions
      WHERE status = 'active' AND next_run_date <= ?
    `).all(today) as any[];

    if (scheduledTransactions.length === 0) return;

    const transactionsToInsert: any[] = [];
    const scheduledUpdates: any[] = [];
    const accountIdsToUpdate: Set<number> = new Set();

    for (const scheduled of scheduledTransactions) {
      const nextRunDate = calculateNextRunDate(today, scheduled.period_type, scheduled.interval_value);
      let newStatus = scheduled.status;

      if (scheduled.end_type === 'after_count') {
        const maxRuns = parseInt(scheduled.end_value || '0');
        if (scheduled.run_count + 1 >= maxRuns) {
          newStatus = 'completed';
        }
      }

      if (scheduled.end_type === 'until_date' && scheduled.end_value) {
        const nextNextRunDate = calculateNextRunDate(nextRunDate, scheduled.period_type, scheduled.interval_value);
        if (dayjs(nextNextRunDate).isAfter(dayjs(scheduled.end_value))) {
          newStatus = 'completed';
        }
      }

      const amount = scheduled.type === 'expense' ? -Math.abs(scheduled.amount) : Math.abs(scheduled.amount);
      
      if (scheduled.type === 'transfer' && scheduled.target_account_id) {
        transactionsToInsert.push({
          book_id: scheduled.book_id,
          type: 'transfer',
          category_id: scheduled.category_id,
          amount: -Math.abs(scheduled.amount),
          transaction_date: today,
          account_id: scheduled.source_account_id,
          notes: scheduled.description || '自动转账',
          original_currency: scheduled.currency,
          original_amount: Math.abs(scheduled.amount),
          scheduled_transaction_id: scheduled.id
        });
        transactionsToInsert.push({
          book_id: scheduled.book_id,
          type: 'transfer',
          category_id: scheduled.category_id,
          amount: Math.abs(scheduled.amount),
          transaction_date: today,
          account_id: scheduled.target_account_id,
          notes: scheduled.description || '自动转账',
          original_currency: scheduled.currency,
          original_amount: Math.abs(scheduled.amount),
          scheduled_transaction_id: scheduled.id
        });
        accountIdsToUpdate.add(scheduled.target_account_id);
      } else {
        transactionsToInsert.push({
          book_id: scheduled.book_id,
          type: scheduled.type,
          category_id: scheduled.category_id,
          amount,
          transaction_date: today,
          account_id: scheduled.source_account_id,
          notes: scheduled.description || '',
          original_currency: scheduled.currency,
          original_amount: Math.abs(scheduled.amount),
          scheduled_transaction_id: scheduled.id
        });
      }

      accountIdsToUpdate.add(scheduled.source_account_id);
      scheduledUpdates.push({
        id: scheduled.id,
        last_run_date: today,
        next_run_date: newStatus === 'completed' ? today : nextRunDate,
        status: newStatus,
        run_count: scheduled.run_count + 1
      });

      if (scheduled.reminder_days > 0) {
        const reminderDate = dayjs(scheduled.next_run_date).subtract(scheduled.reminder_days, 'day');
        if (dayjs().isSame(reminderDate, 'day')) {
          new Notification({
            title: '账单提醒',
            body: `${scheduled.description || '交易'}将于 ${scheduled.reminder_days} 天后执行\n金额: ${Math.abs(scheduled.amount) / 100} ${scheduled.currency}`,
            silent: false
          }).show();
        }
      }
    }

    withTransaction((txDb) => {
      const insertStmt = txDb.prepare(`
        INSERT INTO transactions (book_id, type, category_id, amount, transaction_date, account_id, notes, original_currency, original_amount, scheduled_transaction_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `);

      transactionsToInsert.forEach((tx) => {
        insertStmt.run(
          tx.book_id, tx.type, tx.category_id, tx.amount, tx.transaction_date,
          tx.account_id, tx.notes, tx.original_currency, tx.original_amount, tx.scheduled_transaction_id
        );
      });

      const updateStmt = txDb.prepare(`
        UPDATE scheduled_transactions
        SET last_run_date = ?, run_count = ?, next_run_date = ?, status = ?, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `);

      scheduledUpdates.forEach((update) => {
        updateStmt.run(update.last_run_date, update.run_count, update.next_run_date, update.status, update.id);
      });

      const accountUpdateStmt = txDb.prepare(`
        UPDATE accounts SET current_balance = (
          SELECT initial_balance + COALESCE(SUM(amount), 0) FROM transactions WHERE account_id = accounts.id
        ) WHERE id = ?
      `);

      accountIdsToUpdate.forEach((accountId) => {
        accountUpdateStmt.run(accountId);
      });
    });

    if (transactionsToInsert.length > 0) {
      new Notification({
        title: '周期性交易执行',
        body: `已自动记录 ${transactionsToInsert.length} 条交易`,
        silent: false
      }).show();
    }
  } catch (error) {
    console.error('Error running scheduled transactions:', error);
  }
}

export function startScheduler(): NodeJS.Timeout {
  runScheduledTransactions();
  return setInterval(runScheduledTransactions, 5 * 60 * 1000);
}
