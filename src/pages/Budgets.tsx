import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import dayjs from 'dayjs';

const Budgets: React.FC = () => {
  const { currentBook, categories } = useApp();
  const [budgets, setBudgets] = useState<any[]>([]);
  const [showModal, setShowModal] = useState(false);
  const [editingBudget, setEditingBudget] = useState<any>(null);
  const [selectedMonth, setSelectedMonth] = useState(dayjs().format('YYYY-MM'));
  const [formData, setFormData] = useState({
    category_id: '',
    amount: '',
    carry_over_enabled: false,
    carry_over_ratio: 100
  });

  useEffect(() => {
    if (currentBook) {
      loadBudgets();
    }
  }, [currentBook, selectedMonth]);

  const loadBudgets = async () => {
    if (!currentBook) return;
    const response = await window.electronAPI.budgets.getAll(currentBook.id, selectedMonth);
    if (response.success) {
      setBudgets(response.data || []);
    }
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: 'CNY',
      minimumFractionDigits: 2
    }).format(amount / 100);
  };

  const getProgressColor = (percentage: number) => {
    if (percentage < 50) return 'bg-green-500';
    if (percentage < 80) return 'bg-yellow-500';
    if (percentage < 100) return 'bg-orange-500';
    return 'bg-red-500';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook) return;

    const data = {
      book_id: currentBook.id,
      category_id: parseInt(formData.category_id),
      month: selectedMonth,
      amount: Math.round(parseFloat(formData.amount) * 100),
      carry_over_enabled: formData.carry_over_enabled ? 1 : 0,
      carry_over_ratio: formData.carry_over_ratio
    };

    let response;
    if (editingBudget) {
      response = await window.electronAPI.budgets.update(editingBudget.id, data);
    } else {
      response = await window.electronAPI.budgets.create(data);
    }

    if (response.success) {
      setShowModal(false);
      setEditingBudget(null);
      setFormData({ category_id: '', amount: '', carry_over_enabled: false, carry_over_ratio: 100 });
      loadBudgets();
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('确定要删除这个预算吗？')) {
      const response = await window.electronAPI.budgets.delete(id);
      if (response.success) {
        loadBudgets();
      }
    }
  };

  const totalBudget = budgets.reduce((sum, b) => sum + b.amount, 0);
  const totalSpent = budgets.reduce((sum, b) => sum + (b.spent || 0), 0);
  const totalCarryOver = budgets.reduce((sum, b) => sum + (b.carry_over_amount || 0), 0);

  const expenseCategories = categories.filter(c => c.type === 'expense');

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">预算管理</h1>
        <div className="flex items-center gap-4">
          <input
            type="month"
            value={selectedMonth}
            onChange={e => setSelectedMonth(e.target.value)}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
          <button
            onClick={() => {
              setEditingBudget(null);
              setFormData({ category_id: '', amount: '', carry_over_enabled: false, carry_over_ratio: 100 });
              setShowModal(true);
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2"
          >
            <span>➕</span>
            <span>添加预算</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">总预算</div>
          <div className="text-2xl font-bold text-blue-600">{formatCurrency(totalBudget)}</div>
          {totalCarryOver > 0 && (
            <div className="text-xs text-green-600 mt-1">含上月结转 {formatCurrency(totalCarryOver)}</div>
          )}
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">已支出</div>
          <div className="text-2xl font-bold text-red-600">{formatCurrency(totalSpent)}</div>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">剩余</div>
          <div className={`text-2xl font-bold ${totalBudget - totalSpent >= 0 ? 'text-green-600' : 'text-red-600'}`}>
            {formatCurrency(totalBudget - totalSpent)}
          </div>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">使用率</div>
          <div className="text-2xl font-bold text-gray-800">
            {totalBudget > 0 ? ((totalSpent / totalBudget) * 100).toFixed(1) : '0'}%
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl p-6 shadow-sm mb-6">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-semibold text-gray-800">总预算进度</h2>
        </div>
        <div className="h-8 bg-gray-100 rounded-full overflow-hidden relative">
          <div
            className={`h-full ${getProgressColor(totalBudget > 0 ? (totalSpent / totalBudget) * 100 : 0)} transition-all duration-500 rounded-full`}
            style={{ width: `${Math.min((totalSpent / totalBudget) * 100, 100)}%` }}
          />
          <div className="absolute inset-0 flex items-center justify-center text-sm font-medium text-gray-700">
            {formatCurrency(totalSpent)} / {formatCurrency(totalBudget)}
          </div>
        </div>
      </div>

      <div className="bg-white rounded-xl p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">分类预算</h2>
        
        {budgets.length > 0 ? (
          <div className="space-y-6">
            {budgets.map(budget => {
              const totalBudgetForCat = budget.amount + (budget.carry_over_amount || 0);
              const percentage = totalBudgetForCat > 0 ? Math.min((budget.spent || 0) / totalBudgetForCat * 100, 150) : 0;
              const overAmount = Math.max((budget.spent || 0) - totalBudgetForCat, 0);
              
              return (
                <div key={budget.id} className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="text-2xl">{budget.category_icon}</span>
                      <div>
                        <span className="font-medium text-gray-800">{budget.category_name}</span>
                        {budget.carry_over_enabled && (
                          <span className="ml-2 text-xs bg-green-100 text-green-700 px-2 py-0.5 rounded-full">
                            自动结转 {budget.carry_over_ratio}%
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-4">
                      <span className="text-sm text-gray-500">
                        {formatCurrency(budget.spent || 0)} / {formatCurrency(totalBudgetForCat)}
                      </span>
                      {overAmount > 0 && (
                        <span className="text-sm text-red-600 font-medium">
                          超支 {formatCurrency(overAmount)}
                        </span>
                      )}
                      <span className="text-sm font-medium text-gray-700">
                        {percentage.toFixed(0)}%
                      </span>
                      <div className="flex gap-1">
                        <button
                          onClick={() => {
                            setEditingBudget(budget);
                            setFormData({
                              category_id: budget.category_id.toString(),
                              amount: (budget.amount / 100).toString(),
                              carry_over_enabled: budget.carry_over_enabled === 1,
                              carry_over_ratio: budget.carry_over_ratio || 100
                            });
                            setShowModal(true);
                          }}
                          className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                        >
                          ✏️
                        </button>
                        <button
                          onClick={() => handleDelete(budget.id)}
                          className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                        >
                          🗑️
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="h-4 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className={`h-full ${getProgressColor(percentage)} transition-all duration-500 rounded-full`}
                      style={{ width: `${Math.min(percentage, 100)}%` }}
                    />
                  </div>
                  {budget.carry_over_amount > 0 && (
                    <div className="text-xs text-green-600">
                      上月结转: {formatCurrency(budget.carry_over_amount)}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="text-center py-12 text-gray-400">
            <div className="text-4xl mb-4">💰</div>
            <div>暂无预算设置</div>
            <div className="text-sm mt-2">点击右上角按钮为分类设置预算</div>
          </div>
        )}
      </div>

      <div className="mt-6 bg-blue-50 border border-blue-200 rounded-xl p-6">
        <h3 className="font-semibold text-blue-800 mb-2">💡 预算结转说明</h3>
        <ul className="text-sm text-blue-700 space-y-1">
          <li>• 启用结转后，每月1日自动将上月未用完的预算按比例结转到本月</li>
          <li>• 结转比例可设置为0-100%，设置100%表示全额结转</li>
          <li>• 结转金额不影响基础预算额度，仅作为额外额度累加</li>
          <li>• 建议对非月度固定支出的分类启用结转功能</li>
        </ul>
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-6">
              {editingBudget ? '编辑预算' : '添加预算'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">分类</label>
                <select
                  required
                  value={formData.category_id}
                  onChange={e => setFormData({ ...formData, category_id: e.target.value })}
                  disabled={!!editingBudget}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none disabled:bg-gray-100"
                >
                  <option value="">选择分类</option>
                  {expenseCategories
                    .filter(cat => !editingBudget || cat.id === editingBudget.category_id)
                    .map(cat => (
                      <option key={cat.id} value={cat.id}>{cat.icon} {cat.name}</option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">预算金额</label>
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

              <div className="border-t pt-4">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-sm font-medium text-gray-700">自动结转</span>
                  <button
                    type="button"
                    onClick={() => setFormData({ ...formData, carry_over_enabled: !formData.carry_over_enabled })}
                    className={`relative w-12 h-6 rounded-full transition-colors ${
                      formData.carry_over_enabled ? 'bg-blue-500' : 'bg-gray-300'
                    }`}
                  >
                    <div
                      className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-transform ${
                        formData.carry_over_enabled ? 'translate-x-7' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>
                
                {formData.carry_over_enabled && (
                  <div>
                    <label className="block text-sm font-medium text-gray-700 mb-1">
                      结转比例: {formData.carry_over_ratio}%
                    </label>
                    <input
                      type="range"
                      min="0"
                      max="100"
                      value={formData.carry_over_ratio}
                      onChange={e => setFormData({ ...formData, carry_over_ratio: parseInt(e.target.value) })}
                      className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                    />
                    <div className="flex justify-between text-xs text-gray-500 mt-1">
                      <span>0%</span>
                      <span>50%</span>
                      <span>100%</span>
                    </div>
                  </div>
                )}
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingBudget(null);
                  }}
                  className="flex-1 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  {editingBudget ? '保存修改' : '添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Budgets;
