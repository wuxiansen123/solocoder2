import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const COLORS = ['#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6', '#EC4899', '#06B6D4'];

const Reports: React.FC = () => {
  const { currentBook, categories, transactions } = useApp();
  const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
  const [monthlyData, setMonthlyData] = useState<any[]>([]);
  const [categoryData, setCategoryData] = useState<any[]>([]);

  useEffect(() => {
    if (currentBook) {
      generateReportData();
    }
  }, [currentBook, selectedYear, transactions]);

  const generateReportData = () => {
    const yearlyTransactions = transactions.filter(t => 
      t.transaction_date.startsWith(selectedYear)
    );

    const months: any = {};
    for (let i = 1; i <= 12; i++) {
      const monthKey = `${selectedYear}-${String(i).padStart(2, '0')}`;
      months[monthKey] = { month: monthKey, income: 0, expense: 0 };
    }

    yearlyTransactions.forEach(tx => {
      const monthKey = tx.transaction_date.slice(0, 7);
      if (months[monthKey]) {
        if (tx.type === 'income') {
          months[monthKey].income += Math.abs(tx.amount) / 100;
        } else if (tx.type === 'expense') {
          months[monthKey].expense += Math.abs(tx.amount) / 100;
        }
      }
    });

    setMonthlyData(Object.values(months));

    const categoryTotals: any = {};
    yearlyTransactions
      .filter(tx => tx.type === 'expense')
      .forEach(tx => {
        const catName = tx.category_name || '未分类';
        if (!categoryTotals[catName]) {
          categoryTotals[catName] = { name: catName, value: 0 };
        }
        categoryTotals[catName].value += Math.abs(tx.amount) / 100;
      });

    setCategoryData(Object.values(categoryTotals).sort((a, b) => b.value - a.value));
  };

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: 'CNY',
      minimumFractionDigits: 2
    }).format(amount);
  };

  const exportToPDF = async () => {
    const doc = new jsPDF();
    
    doc.setFontSize(20);
    doc.text('年度财务报告', 105, 20, { align: 'center' });
    
    doc.setFontSize(12);
    doc.text(`账本: ${currentBook?.name || '默认账本'}`, 14, 35);
    doc.text(`年份: ${selectedYear}`, 14, 45);
    doc.text(`生成日期: ${new Date().toLocaleDateString('zh-CN')}`, 14, 55);

    const totalIncome = monthlyData.reduce((sum, d) => sum + d.income, 0);
    const totalExpense = monthlyData.reduce((sum, d) => sum + d.expense, 0);
    
    doc.setFontSize(14);
    doc.text('收支汇总', 14, 75);
    doc.setFontSize(12);
    doc.text(`总收入: ${formatCurrency(totalIncome)}`, 14, 85);
    doc.text(`总支出: ${formatCurrency(totalExpense)}`, 14, 95);
    doc.text(`净结余: ${formatCurrency(totalIncome - totalExpense)}`, 14, 105);

    const tableData = monthlyData.map(d => [
      d.month,
      formatCurrency(d.income),
      formatCurrency(d.expense),
      formatCurrency(d.income - d.expense)
    ]);

    autoTable(doc, {
      head: [['月份', '收入', '支出', '结余']],
      body: tableData,
      startY: 120
    });

    if (categoryData.length > 0) {
      const categoryTableData = categoryData.map(d => [
        d.name,
        formatCurrency(d.value),
        `${((d.value / totalExpense) * 100).toFixed(1)}%`
      ]);

      autoTable(doc, {
        head: [['分类', '金额', '占比']],
        body: categoryTableData,
        startY: (doc as any).lastAutoTable.finalY + 20
      });
    }

    const result = await window.electronAPI.dialog.showSaveDialog({
      filters: [{ name: 'PDF文件', extensions: ['pdf'] }],
      defaultPath: `财务报告_${selectedYear}.pdf`
    });

    if (!result.canceled && result.filePath) {
      doc.save(result.filePath);
    }
  };

  const years = Array.from({ length: 5 }, (_, i) => (new Date().getFullYear() - i).toString());

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">财务报表</h1>
        <div className="flex items-center gap-4">
          <select
            value={selectedYear}
            onChange={e => setSelectedYear(e.target.value)}
            className="px-4 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            {years.map(year => (
              <option key={year} value={year}>{year}年</option>
            ))}
          </select>
          <button
            onClick={exportToPDF}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2"
          >
            <span>📥</span>
            <span>导出PDF</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">年度总收入</div>
          <div className="text-2xl font-bold text-green-600">
            {formatCurrency(monthlyData.reduce((sum, d) => sum + d.income, 0))}
          </div>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">年度总支出</div>
          <div className="text-2xl font-bold text-red-600">
            {formatCurrency(monthlyData.reduce((sum, d) => sum + d.expense, 0))}
          </div>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">年度净结余</div>
          <div className="text-2xl font-bold text-blue-600">
            {formatCurrency(
              monthlyData.reduce((sum, d) => sum + d.income, 0) - 
              monthlyData.reduce((sum, d) => sum + d.expense, 0)
            )}
          </div>
        </div>
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <div className="text-gray-500 text-sm mb-2">交易笔数</div>
          <div className="text-2xl font-bold text-gray-800">
            {transactions.filter(t => t.transaction_date.startsWith(selectedYear)).length}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mb-6">
        <div className="bg-white rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">月度收支趋势</h2>
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={monthlyData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
              <XAxis dataKey="month" stroke="#6b7280" tick={{ fontSize: 12 }} />
              <YAxis stroke="#6b7280" />
              <Tooltip formatter={(value: number) => formatCurrency(value)} />
              <Legend />
              <Bar dataKey="income" name="收入" fill="#10B981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="expense" name="支出" fill="#EF4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-white rounded-xl p-6 shadow-sm">
          <h2 className="text-lg font-semibold text-gray-800 mb-4">支出分类占比</h2>
          {categoryData.length > 0 ? (
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={categoryData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={100}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                >
                  {categoryData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip formatter={(value: number) => formatCurrency(value)} />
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
        <h2 className="text-lg font-semibold text-gray-800 mb-4">分类支出明细</h2>
        {categoryData.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="text-left text-gray-500 text-sm border-b">
                  <th className="pb-3 font-medium">分类</th>
                  <th className="pb-3 font-medium">金额</th>
                  <th className="pb-3 font-medium">占比</th>
                  <th className="pb-3 font-medium w-1/2">分布</th>
                </tr>
              </thead>
              <tbody>
                {categoryData.map((cat, index) => {
                  const total = categoryData.reduce((sum, c) => sum + c.value, 0);
                  const percent = total > 0 ? (cat.value / total) * 100 : 0;
                  return (
                    <tr key={cat.name} className="border-b last:border-b-0 hover:bg-gray-50">
                      <td className="py-3 text-gray-800 font-medium">{cat.name}</td>
                      <td className="py-3 text-gray-800">{formatCurrency(cat.value)}</td>
                      <td className="py-3 text-gray-600">{percent.toFixed(1)}%</td>
                      <td className="py-3">
                        <div className="h-4 bg-gray-100 rounded-full overflow-hidden">
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${percent}%`,
                              backgroundColor: COLORS[index % COLORS.length]
                            }}
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-center py-12 text-gray-400">
            暂无分类支出数据
          </div>
        )}
      </div>
    </div>
  );
};

export default Reports;
