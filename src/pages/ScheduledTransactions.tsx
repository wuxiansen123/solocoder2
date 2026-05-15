import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import dayjs from 'dayjs';

const ScheduledTransactions: React.FC = () => {
  const { currentBook, accounts, categories } = useApp();
  const [transactions, setTransactions] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingTx, setEditingTx] = useState<any>(null);
  const [formData, setFormData] = useState({
    source_account_id: '',
    target_account_id: '',
    category_id: '',
    type: 'expense' as 'income' | 'expense' | 'transfer',
    amount: '',
    currency: 'CNY',
    description: '',
    period_type: 'monthly' as 'daily' | 'weekly' | 'monthly' | 'yearly',
    interval_value: '1',
    effective_date: dayjs().format('YYYY-MM-DD'),
    end_type: 'never' as 'never' | 'after_count' | 'until_date',
    end_value: '',
    reminder_days: '3'
  });

  useEffect(() => {
    if (currentBook) {
      loadScheduledTransactions();
    }
  }, [currentBook]);

  const loadScheduledTransactions = async () => {
    if (!currentBook) return;
    const response = await window.electronAPI.scheduledTransactions.getAll(currentBook.id);
    if (response.success) {
      setTransactions(response.data || []);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook) return;

    const data = {
      ...formData,
      book_id: currentBook.id,
      source_account_id: parseInt(formData.source_account_id),
      target_account_id: formData.target_account_id ? parseInt(formData.target_account_id) : null,
      category_id: parseInt(formData.category_id),
      amount: Math.round(parseFloat(formData.amount) * 100),
      interval_value: parseInt(formData.interval_value),
      reminder_days: parseInt(formData.reminder_days),
      next_run_date: calculateNextRunDate(formData.effective_date, formData.period_type, parseInt(formData.interval_value))
    };

    let response;
    if (editingTx) {
      response = await window.electronAPI.scheduledTransactions.update(editingTx.id, data);
    } else {
      response = await window.electronAPI.scheduledTransactions.create(data);
    }

    if (response.success) {
      setShowModal(false);
      setEditingTx(null);
      resetForm();
      loadScheduledTransactions();
    }
  };

  const calculateNextRunDate = (effectiveDate: string, periodType: string, interval: number): string => {
    const date = dayjs(effectiveDate);
    switch (periodType) {
      case 'daily':
        return date.add(interval, 'day').format('YYYY-MM-DD');
      case 'weekly':
        return date.add(interval, 'week').format('YYYY-MM-DD');
      case 'monthly':
        return date.add(interval, 'month').format('YYYY-MM-DD');
      case 'yearly':
        return date.add(interval, 'year').format('YYYY-MM-DD');
      default:
        return date.format('YYYY-MM-DD');
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('确定要删除这个周期性交易吗？')) {
      const response = await window.electronAPI.scheduledTransactions.delete(id);
      if (response.success) {
        loadScheduledTransactions();
      }
    }
  };

  const handleToggleStatus = async (tx: any) => {
    const newStatus = tx.status === 'active' ? 'paused' : 'active';
    const response = await window.electronAPI.scheduledTransactions.update(tx.id, { ...tx, status: newStatus });
    if (response.success) {
      loadScheduledTransactions();
    }
  };

  const resetForm = () => {
    setFormData({
      source_account_id: '',
      target_account_id: '',
      category_id: '',
      type: 'expense',
      amount: '',
      currency: 'CNY',
      description: '',
      period_type: 'monthly',
      interval_value: '1',
      effective_date: dayjs().format('YYYY-MM-DD'),
      end_type: 'never',
      end_value: '',
      reminder_days: '3'
    });
  };

  const expenseCategories = categories.filter(c => c.type === 'expense');
  const incomeCategories = categories.filter(c => c.type === 'income');

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">周期性交易</h1>
        <button
          onClick={() => {
            setEditingTx(null);
            resetForm();
            setShowModal(true);
          }}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2"
        >
          <span>➕</span>
          <span>添加周期性交易</span>
        </button>
      </div>

      <div className="bg-white rounded-xl shadow-sm overflow-hidden">
        {transactions.length > 0 ? (
          <div className="divide-y">
            {transactions.map(tx => (
              <div key={tx.id} className="p-4 hover:bg-gray-50 transition-colors">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-4">
                    <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                      tx.type === 'income' ? 'bg-green-100 text-green-600' : 
                      tx.type === 'expense' ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'
                    }`}>
                      🔄
                    </div>
                    <div>
                      <div className="font-medium text-gray-800">{tx.description || tx.category_name}</div>
                      <div className="text-sm text-gray-500">
                        {tx.account_name} · {getPeriodLabel(tx.period_type, tx.interval_value)} · 下次执行: {tx.next_run_date}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className={`text-lg font-semibold ${
                      tx.type === 'income' ? 'text-green-600' : 
                      tx.type === 'expense' ? 'text-red-600' : 'text-blue-600'
                    }`}>
                      {tx.type === 'income' ? '+' : '-'}{(tx.amount / 100).toFixed(2)} {tx.currency}
                    </span>
                    <span className={`px-2 py-1 rounded-full text-xs font-medium ${
                      tx.status === 'active' ? 'bg-green-100 text-green-700' : 
                      tx.status === 'paused' ? 'bg-yellow-100 text-yellow-700' : 'bg-gray-100 text-gray-700'
                    }`}>
                      {tx.status === 'active' ? '运行中' : tx.status === 'paused' ? '已暂停' : '已完成'}
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={() => handleToggleStatus(tx)}
                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        title={tx.status === 'active' ? '暂停' : '恢复'}
                      >
                        {tx.status === 'active' ? '⏸️' : '▶️'}
                      </button>
                      <button
                        onClick={() => {
                          setEditingTx(tx);
                          setFormData({
                            source_account_id: tx.source_account_id.toString(),
                            target_account_id: tx.target_account_id?.toString() || '',
                            category_id: tx.category_id.toString(),
                            type: tx.type,
                            amount: (tx.amount / 100).toString(),
                            currency: tx.currency,
                            description: tx.description || '',
                            period_type: tx.period_type,
                            interval_value: tx.interval_value.toString(),
                            effective_date: tx.effective_date,
                            end_type: tx.end_type,
                            end_value: tx.end_value || '',
                            reminder_days: tx.reminder_days.toString()
                          });
                          setShowModal(true);
                        }}
                        className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        title="编辑"
                      >
                        ✏️
                      </button>
                      <button
                        onClick={() => handleDelete(tx.id)}
                        className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        title="删除"
                      >
                        🗑️
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-12 text-center text-gray-400">
            <div className="text-4xl mb-4">🔄</div>
            <div>暂无周期性交易</div>
            <div className="text-sm mt-2">点击右上角按钮添加自动交易，如每月房租、工资等</div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-gray-800 mb-6">
              {editingTx ? '编辑周期性交易' : '添加周期性交易'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="flex gap-2">
                {(['expense', 'income', 'transfer'] as const).map(type => (
                  <button
                    key={type}
                    type="button"
                    onClick={() => setFormData({ ...formData, type, category_id: '' })}
                    className={`flex-1 py-2 rounded-lg font-medium transition-colors ${
                      formData.type === type
                        ? type === 'income' ? 'bg-green-500 text-white' :
                          type === 'expense' ? 'bg-red-500 text-white' :
                          'bg-blue-500 text-white'
                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                    }`}
                  >
                    {type === 'income' ? '收入' : type === 'expense' ? '支出' : '转账'}
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">描述</label>
                <input
                  type="text"
                  required
                  value={formData.description}
                  onChange={e => setFormData({ ...formData, description: e.target.value })}
                  placeholder="例如：每月房租、工资"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">金额</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  required
                  value={formData.amount}
                  onChange={e => setFormData({ ...formData, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-lg font-medium"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">分类</label>
                <select
                  required
                  value={formData.category_id}
                  onChange={e => setFormData({ ...formData, category_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">选择分类</option>
                  {(formData.type === 'income' ? incomeCategories : expenseCategories).map(cat => (
                    <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">账户</label>
                <select
                  required
                  value={formData.source_account_id}
                  onChange={e => setFormData({ ...formData, source_account_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">选择账户</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.icon} {acc.name}</option>
                  ))}
                </select>
              </div>

              {formData.type === 'transfer' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">转入账户</label>
                  <select
                    required
                    value={formData.target_account_id}
                    onChange={e => setFormData({ ...formData, target_account_id: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    <option value="">选择转入账户</option>
                    {accounts.map(acc => (
                      <option key={acc.id} value={acc.id}>{acc.icon} {acc.name}</option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">周期类型</label>
                  <select
                    value={formData.period_type}
                    onChange={e => setFormData({ ...formData, period_type: e.target.value as any })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  >
                    <option value="daily">每天</option>
                    <option value="weekly">每周</option>
                    <option value="monthly">每月</option>
                    <option value="yearly">每年</option>
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">间隔</label>
                  <input
                    type="number"
                    min="1"
                    required
                    value={formData.interval_value}
                    onChange={e => setFormData({ ...formData, interval_value: e.target.value })}
                    className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">首次执行日期</label>
                <input
                  type="date"
                  required
                  value={formData.effective_date}
                  onChange={e => setFormData({ ...formData, effective_date: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">结束方式</label>
                <select
                  value={formData.end_type}
                  onChange={e => setFormData({ ...formData, end_type: e.target.value as any })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="never">永不结束</option>
                  <option value="after_count">执行N次后结束</option>
                  <option value="until_date">到指定日期结束</option>
                </select>
              </div>

              {formData.end_type !== 'never' && (
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">
                    {formData.end_type === 'after_count' ? '执行次数' : '结束日期'}
                  </label>
                  {formData.end_type === 'after_count' ? (
                    <input
                      type="number"
                      min="1"
                      value={formData.end_value}
                      onChange={e => setFormData({ ...formData, end_value: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    />
                  ) : (
                    <input
                      type="date"
                      value={formData.end_value}
                      onChange={e => setFormData({ ...formData, end_value: e.target.value })}
                      className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                    />
                  )}
                </div>
              )}

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">提前提醒天数</label>
                <input
                  type="number"
                  min="0"
                  max="30"
                  value={formData.reminder_days}
                  onChange={e => setFormData({ ...formData, reminder_days: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
                <p className="text-xs text-gray-500 mt-1">设置为0表示不提醒</p>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingTx(null);
                  }}
                  className="flex-1 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  {editingTx ? '保存修改' : '添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

function getPeriodLabel(periodType: string, interval: number): string {
  const labels: Record<string, string> = {
    daily: '天',
    weekly: '周',
    monthly: '月',
    yearly: '年'
  };
  return `每${interval}${labels[periodType]}`;
}

export default ScheduledTransactions;
