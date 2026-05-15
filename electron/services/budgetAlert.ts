import { Notification } from 'electron';
import { db } from '../database/init';
import dayjs from 'dayjs';

export async function checkBudgetAlerts(bookId?: number): Promise<void> {
  try {
    const currentMonth = dayjs().format('YYYY-MM');
    
    let whereClause = 'WHERE b.month = ? AND ba.triggered = 0';
    const params: any[] = [currentMonth];
    
    if (bookId) {
      whereClause += ' AND b.book_id = ?';
      params.push(bookId);
    }

    const budgets = db.prepare(`
      SELECT b.*, c.name as category_name,
        COALESCE(SUM(ABS(t.amount)), 0) as spent
      FROM budgets b
      JOIN categories c ON b.category_id = c.id
      LEFT JOIN transactions t ON t.category_id = c.id 
        AND t.book_id = b.book_id 
        AND t.type = 'expense'
        AND strftime('%Y-%m', t.transaction_date) = b.month
      LEFT JOIN budget_alerts ba ON ba.book_id = b.book_id 
        AND ba.category_id = b.category_id 
        AND ba.month = b.month
      ${whereClause}
      GROUP BY b.id
    `).all(...params) as any[];

    for (const budget of budgets) {
      if (budget.amount <= 0) continue;

      const usagePercent = (budget.spent / budget.amount) * 100;

      if (usagePercent >= 100) {
        await triggerAlert(budget, 'critical', 100);
      } else if (usagePercent >= 80) {
        await triggerAlert(budget, 'warning', 80);
      }
    }
  } catch (error) {
    console.error('Error checking budget alerts:', error);
  }
}

async function triggerAlert(budget: any, alertType: 'warning' | 'critical', threshold: number): Promise<void> {
  const existingAlert = db.prepare(`
    SELECT id FROM budget_alerts
    WHERE book_id = ? AND category_id = ? AND month = ? AND alert_type = ?
  `).get(budget.book_id, budget.category_id, budget.month, alertType);

  if (existingAlert) return;

  db.prepare(`
    INSERT INTO budget_alerts (book_id, category_id, month, alert_type, threshold, triggered, triggered_at)
    VALUES (?, ?, ?, ?, ?, 1, CURRENT_TIMESTAMP)
  `).run(budget.book_id, budget.category_id, budget.month, alertType, threshold);

  const remaining = budget.amount - budget.spent;
  const message = alertType === 'critical'
    ? `已超预算 ${Math.abs(remaining) / 100} 元！`
    : `预算使用率已达 ${threshold}%，剩余 ${remaining / 100} 元`;

  const notification = new Notification({
    title: alertType === 'critical' ? '预算超支警告 ⚠️' : '预算提醒 📊',
    body: `【${budget.category_name}】${message}`,
    silent: false
  });
  notification.show();
}

export async function carryOverBudget(): Promise<void> {
  try {
    const today = dayjs();
    if (today.date() !== 1) return;

    const lastMonth = today.subtract(1, 'month').format('YYYY-MM');
    const currentMonth = today.format('YYYY-MM');

    const budgets = db.prepare(`
      SELECT * FROM budgets 
      WHERE month = ? AND carry_over_enabled = 1
    `).all(lastMonth) as any[];

    for (const budget of budgets) {
      const spent = db.prepare(`
        SELECT COALESCE(SUM(ABS(amount)), 0) as total
        FROM transactions
        WHERE book_id = ? AND category_id = ? AND type = 'expense'
          AND strftime('%Y-%m', transaction_date) = ?
      `).get(budget.book_id, budget.category_id, lastMonth) as any;

      const remaining = budget.amount - spent.total;
      if (remaining > 0) {
        const carryOverAmount = Math.round(remaining * (budget.carry_over_ratio / 100));

        const currentBudget = db.prepare(`
          SELECT * FROM budgets WHERE book_id = ? AND category_id = ? AND month = ?
        `).get(budget.book_id, budget.category_id, currentMonth);

        if (currentBudget) {
          db.prepare(`
            UPDATE budgets SET carry_over_amount = carry_over_amount + ?, updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
          `).run(carryOverAmount, currentBudget.id);
        } else {
          db.prepare(`
            INSERT INTO budgets (book_id, category_id, month, amount, carry_over_enabled, carry_over_ratio, carry_over_amount)
            VALUES (?, ?, ?, ?, ?, ?, ?)
          `).run(
            budget.book_id, budget.category_id, currentMonth, carryOverAmount,
            budget.carry_over_enabled, budget.carry_over_ratio, carryOverAmount
          );
        }
      }
    }
  } catch (error) {
    console.error('Error carrying over budget:', error);
  }
}

export function startBudgetAlertScheduler(): NodeJS.Timeout[] {
  const intervals: NodeJS.Timeout[] = [];
  
  intervals.push(setInterval(() => checkBudgetAlerts(), 60 * 60 * 1000));
  intervals.push(setInterval(() => carryOverBudget(), 24 * 60 * 60 * 1000));
  
  checkBudgetAlerts();
  carryOverBudget();
  
  return intervals;
}
