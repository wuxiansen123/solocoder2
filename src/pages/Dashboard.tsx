import React, { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { useApp } from '../context/AppContext';
import { MonthlyStats, CategorySummary, MonthlyTotals } from '../types';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4'];

const Dashboard: React.FC = () => {
  const { currentBook, accounts, transactions } = useApp();
  const [monthlyStats, setMonthlyStats] = useState<MonthlyStats[]>([]);
  const [categorySummary, setCategorySummary] = useState<CategorySummary[]>([]);
  const [monthlyTotals, setMonthlyTotals] = useState<MonthlyTotals>({ total_income: 0, total_expense: 0 });
  const [recentTransactions, setRecentTransactions] = useState<any[]>([]);

  const currentMonth = new Date().toISOString().slice(0, 7);

  useEffect(() => {
    if (currentBook) {
      loadDashboardData();
    }
  }, [currentBook]);

  const loadDashboardData = async () => {
    if (!currentBook) return;

    const [statsRes, summaryRes, totalsRes, recentRes] = await Promise.all([
      window.electronAPI.transactions.getMonthlyStats(currentBook.id, 6),
      window.electronAPI.transactions.getCategorySummary(currentBook.id, currentMonth),
      window.electronAPI.transactions.getMonthlyTotals(currentBook.id, currentMonth),
      window.electronAPI.transactions.getRecent(currentBook.id, 10)
    ]);

    if (statsRes.success) setMonthlyStats(statsRes.data || []);
    if (summaryRes.success) setCategorySummary(summaryRes.data || []);
    if (totalsRes.success) setMonthlyTotals(totalsRes.data || { total_income: 0, total_expense: 0 });
    if (recentRes.success) setRecentTransactions(recentRes.data || []);
  };

  const totalBalance = accounts.reduce((sum, acc) => sum + acc.current_balance, 0);
  const netIncome = monthlyTotals.total_income - monthlyTotals.total_expense;

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: 'CNY',
      minimumFractionDigits: 2
    }).format(amount / 100);
  };

  const chartData = monthlyStats.reverse().map(item => ({
    month: item.month.slice(5),
    收入: item.income / 100,
    支出: item.expense / 100
  }));

  const pieData = categorySummary.map(item => ({
    name: item.category_name,
    value: item.total / 100
  }));

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-800 mb-6">仪表盘</h1>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">总资产</div>
          <div className="text-2xl font-bold text-gray-800">{formatCurrency(totalBalance)}</div>
          <div className="mt-2 text-sm text-gray-500">共 {accounts.length} 个账户</div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">本月收入</div>
          <div className="text-2xl font-bold text-green-600">{formatCurrency(monthlyTotals.total_income)}</div>
          <div className="mt-2 text-sm text-gray-500">{recentTransactions.filter(t => t.type === 'income').length} 笔交易</div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">本月支出</div>
          <div className="text-2xl font-bold text-red-600">{formatCurrency(monthlyTotals.total_expense)}</div>
          <div className="mt-2 text-sm text-gray-500">{recentTransactions.filter(t => t.type === 'expense').length} 笔交易</div>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">本月结余</div>
          <div className={`text-2xl font-bold ${netIncome >= 0 ? 'text-blue-600' : 'text-red-600'}`}>
            {formatCurrency(netIncome)}
          </div>
          <div className="mt-2 text-sm text-gray-500">
            {netIncome >= 0 ? '储蓄良好 👍' : '注意控制支出 ⚠️'}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">收支趋势（近6个月）</h2>
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="month" stroke="#6b7280" />
              <YAxis stroke="#6b7280" />
              <Tooltip />
              <Legend />
              <Line type="monotone" dataKey="收入" stroke="#10B981" strokeWidth={2} dot={{ fill: '#10B981' }} />
              <Line type="monotone" dataKey="支出" stroke="#EF4444" strokeWidth={2} dot={{ fill: '#EF4444' }} />
            </LineChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">支出分类（本月）</h2>
          {pieData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {pieData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value) => `¥${value}`} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="h-64 flex items-center justify-center text-gray-400">
              暂无支出数据
            </div>
          )}
        </div>
      </div>

      <div className="bg-white rounded-xl p-6 shadow-sm">
        <h2 className="text-lg font-semibold text-gray-800 mb-4">最近交易</h2>
        {recentTransactions.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-gray-500 text-sm border-b">
                  <th className="pb-3 font-medium">日期</th>
                  <th className="pb-3 font-medium">分类</th>
                  <th className="pb-3 font-medium">账户</th>
                  <th className="pb-3 font-medium">备注</th>
                  <th className="pb-3 font-medium text-right">金额</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map(tx => (
                  <tr key={tx.id} className="border-b last:border-b-0 hover:bg-gray-50">
                    <td className="py-3 text-gray-600">{tx.transaction_date}</td>
                    <td className="py-3">
                      <span className="flex items-center gap-2">
                        <span>{tx.category_icon}</span>
                        <span className="text-gray-800">{tx.category_name}</span>
                      </span>
                    </td>
                    <td className="py-3 text-gray-600">{tx.account_name}</td>
                    <td className="py-3 text-gray-500 max-w-xs truncate">{tx.notes || '-'}</td>
                    <td className={`py-3 text-right font-medium ${tx.type === 'income' ? 'text-green-600' : 'text-red-600'}`}>
                      {tx.type === 'income' ? '+' : '-'}{formatCurrency(Math.abs(tx.amount))}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="h-32 flex items-center justify-center text-gray-400">
            暂无交易记录
          </div>
        )}
      </div>
    </div>
  );
};

export default Dashboard;
