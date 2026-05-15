import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useApp } from '../context/AppContext';
import dayjs from 'dayjs';
import { validateFile, compressImage, generateThumbnail, blobToBase64 } from '../utils/imageUtils';

const Transactions: React.FC = () => {
  const { currentBook, transactions, accounts, categories, refreshTransactions } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [editingTx, setEditingTx] = useState<any>(null);
  const [attachments, setAttachments] = useState<any[]>([]);
  const [previewAttachment, setPreviewAttachment] = useState<any>(null);
  const [currencies, setCurrencies] = useState<any[]>([]);
  const [filters, setFilters] = useState({
    start_date: '',
    end_date: '',
    category_id: '',
    account_id: '',
    type: 'all',
    search: ''
  });
  const [formData, setFormData] = useState({
    type: 'expense' as 'income' | 'expense' | 'transfer',
    category_id: '',
    amount: '',
    original_currency: 'CNY',
    original_amount: '',
    transaction_date: dayjs().format('YYYY-MM-DD'),
    account_id: '',
    notes: ''
  });

  useEffect(() => {
    loadCurrencies();
  }, []);

  useEffect(() => {
    if (currentBook) {
      refreshTransactions(filters);
    }
  }, [filters, currentBook]);

  const loadCurrencies = async () => {
    const response = await window.electronAPI.currencies.getAll();
    if (response.success) {
      setCurrencies(response.data);
    }
  };

  const groupedTransactions = transactions.reduce((groups: any, tx: any) => {
    const month = tx.transaction_date.slice(0, 7);
    if (!groups[month]) {
      groups[month] = { transactions: [], income: 0, expense: 0 };
    }
    groups[month].transactions.push(tx);
    if (tx.type === 'income') {
      groups[month].income += tx.amount;
    } else if (tx.type === 'expense') {
      groups[month].expense += Math.abs(tx.amount);
    }
    return groups;
  }, {});

  const formatCurrency = (amount: number, currency = 'CNY') => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: currency,
      minimumFractionDigits: 2
    }).format(amount / 100);
  };

  const handleFileUpload = async (files: FileList) => {
    for (const file of Array.from(files)) {
      const validation = validateFile(file);
      if (!validation.valid) {
        alert(validation.error);
        continue;
      }

      try {
        const compressedBlob = await compressImage(file);
        const base64 = await blobToBase64(compressedBlob);
        const thumbnail = await generateThumbnail(file);

        setAttachments(prev => [...prev, {
          file: new File([compressedBlob], file.name, { type: file.type }),
          base64,
          thumbnail,
          name: file.name,
          type: file.type,
          size: compressedBlob.size
        }]);
      } catch (error) {
        console.error('Failed to process file:', error);
        alert('文件处理失败，请重试');
      }
    }
  };

  const handleRemoveAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook) return;

    const data = {
      ...formData,
      book_id: currentBook.id,
      category_id: parseInt(formData.category_id),
      account_id: parseInt(formData.account_id),
      amount: Math.round(parseFloat(formData.amount) * 100),
      original_amount: formData.original_amount ? Math.round(parseFloat(formData.original_amount) * 100) : null,
      attachments
    };

    let response;
    if (editingTx) {
      response = await window.electronAPI.transactions.update(editingTx.id, data);
    } else {
      response = await window.electronAPI.transactions.create(data);
    }

    if (response.success) {
      setShowModal(false);
      setEditingTx(null);
      resetForm();
      refreshTransactions(filters);
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('确定要删除这条交易记录吗？')) {
      const response = await window.electronAPI.transactions.delete(id);
      if (response.success) {
        refreshTransactions(filters);
      }
    }
  };

  const handleEdit = (tx: any) => {
    setEditingTx(tx);
    let txAttachments: any[] = [];
    if (tx.attachments && typeof tx.attachments === 'string') {
      try {
        txAttachments = JSON.parse(tx.attachments);
      } catch {
        txAttachments = [];
      }
    } else if (Array.isArray(tx.attachments)) {
      txAttachments = tx.attachments;
    }
    setAttachments(txAttachments);
    setFormData({
      type: tx.type,
      category_id: tx.category_id.toString(),
      amount: (Math.abs(tx.amount) / 100).toString(),
      original_currency: tx.original_currency || 'CNY',
      original_amount: tx.original_amount ? (tx.original_amount / 100).toString() : '',
      transaction_date: tx.transaction_date,
      account_id: tx.account_id.toString(),
      notes: tx.notes || ''
    });
    setShowModal(true);
  };

  const handleQuickDuplicate = (tx: any) => {
    setEditingTx(null);
    setAttachments([]);
    setFormData({
      type: tx.type,
      category_id: tx.category_id.toString(),
      amount: (Math.abs(tx.amount) / 100).toString(),
      original_currency: tx.original_currency || 'CNY',
      original_amount: tx.original_amount ? (tx.original_amount / 100).toString() : '',
      transaction_date: dayjs().format('YYYY-MM-DD'),
      account_id: tx.account_id.toString(),
      notes: tx.notes || ''
    });
    setShowModal(true);
  };

  const resetForm = () => {
    setFormData({
      type: 'expense',
      category_id: '',
      amount: '',
      original_currency: 'CNY',
      original_amount: '',
      transaction_date: dayjs().format('YYYY-MM-DD'),
      account_id: '',
      notes: ''
    });
    setAttachments([]);
  };

  const expenseCategories = categories.filter(c => c.type === 'expense');
  const incomeCategories = categories.filter(c => c.type === 'income');

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">交易记录</h1>
        <button
          onClick={() => {
            setEditingTx(null);
            resetForm();
            setShowModal(true);
          }}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2"
        >
          <span>➕</span>
          <span>添加交易</span>
        </button>
      </div>

      <div className="bg-white rounded-xl p-4 shadow-sm mb-6">
        <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
          <input
            type="date"
            placeholder="开始日期"
            value={filters.start_date}
            onChange={e => setFilters({ ...filters, start_date: e.target.value })}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
          <input
            type="date"
            placeholder="结束日期"
            value={filters.end_date}
            onChange={e => setFilters({ ...filters, end_date: e.target.value })}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
          <select
            value={filters.type}
            onChange={e => setFilters({ ...filters, type: e.target.value })}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            <option value="all">全部类型</option>
            <option value="income">收入</option>
            <option value="expense">支出</option>
            <option value="transfer">转账</option>
          </select>
          <select
            value={filters.account_id}
            onChange={e => setFilters({ ...filters, account_id: e.target.value })}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          >
            <option value="">全部账户</option>
            {accounts.map(acc => (
              <option key={acc.id} value={acc.id}>{acc.name}</option>
            ))}
          </select>
          <input
            type="text"
            placeholder="搜索备注..."
            value={filters.search}
            onChange={e => setFilters({ ...filters, search: e.target.value })}
            className="px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
          />
          <button
            onClick={() => setFilters({
              start_date: '',
              end_date: '',
              category_id: '',
              account_id: '',
              type: 'all',
              search: ''
            })}
            className="px-3 py-2 border border-gray-300 text-gray-600 rounded-lg hover:bg-gray-50 transition-colors"
          >
            重置筛选
          </button>
        </div>
      </div>

      <div className="space-y-6">
        {Object.entries(groupedTransactions).map(([month, data]: [string, any]) => (
          <div key={month} className="bg-white rounded-xl shadow-sm overflow-hidden">
            <div className="bg-gray-50 px-6 py-3 flex justify-between items-center border-b">
              <span className="font-semibold text-gray-700">{month}</span>
              <div className="flex gap-4 text-sm">
                <span className="text-green-600">收入: {formatCurrency(data.income)}</span>
                <span className="text-red-600">支出: {formatCurrency(data.expense)}</span>
                <span className="text-blue-600">结余: {formatCurrency(data.income - data.expense)}</span>
              </div>
            </div>
            <div className="divide-y">
              {data.transactions.map((tx: any) => {
                let txAttachments: any[] = [];
                if (tx.attachments && typeof tx.attachments === 'string') {
                  try {
                    txAttachments = JSON.parse(tx.attachments);
                  } catch {
                    txAttachments = [];
                  }
                } else if (Array.isArray(tx.attachments)) {
                  txAttachments = tx.attachments;
                }

                return (
                  <div key={tx.id} className="px-6 py-4 hover:bg-gray-50 transition-colors">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-4">
                        <div className={`w-10 h-10 rounded-full flex items-center justify-center ${
                          tx.type === 'income' ? 'bg-green-100 text-green-600' : 
                          tx.type === 'expense' ? 'bg-red-100 text-red-600' : 'bg-blue-100 text-blue-600'
                        }`}>
                          {tx.category_icon}
                        </div>
                        <div>
                          <div className="font-medium text-gray-800 flex items-center gap-2">
                            {tx.category_name}
                            {tx.scheduled_transaction_id && (
                              <span className="text-xs bg-purple-100 text-purple-700 px-2 py-0.5 rounded-full">周期</span>
                            )}
                            {txAttachments.length > 0 && (
                              <span className="text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full">
                                📎 {txAttachments.length}
                              </span>
                            )}
                          </div>
                          <div className="text-sm text-gray-500">
                            {tx.account_name} · {tx.transaction_date}
                            {tx.original_currency && tx.original_currency !== 'CNY' && (
                              <span className="ml-2 text-purple-600">
                                ({tx.original_amount / 100} {tx.original_currency})
                              </span>
                            )}
                          </div>
                          {tx.notes && <div className="text-sm text-gray-400 mt-1">{tx.notes}</div>}
                        </div>
                      </div>
                      <div className="flex items-center gap-4">
                        <span className={`text-lg font-semibold ${
                          tx.type === 'income' ? 'text-green-600' : 
                          tx.type === 'expense' ? 'text-red-600' : 'text-blue-600'
                        }`}>
                          {tx.type === 'income' ? '+' : '-'}{formatCurrency(Math.abs(tx.amount))}
                        </span>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleQuickDuplicate(tx)}
                            className="p-2 text-gray-400 hover:text-green-600 hover:bg-green-50 rounded transition-colors"
                            title="快速复制"
                          >
                            📋
                          </button>
                          <button
                            onClick={() => handleEdit(tx)}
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
                );
              })}
            </div>
          </div>
        ))}

        {transactions.length === 0 && (
          <div className="bg-white rounded-xl p-12 text-center text-gray-400">
            <div className="text-4xl mb-4">📝</div>
            <div>暂无交易记录</div>
            <div className="text-sm mt-2">点击右上角按钮添加第一笔交易</div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
            <h2 className="text-xl font-bold text-gray-800 mb-6">
              {editingTx ? '编辑交易' : '添加交易'}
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
                <label className="block text-sm font-medium text-gray-700 mb-1">币种</label>
                <select
                  value={formData.original_currency}
                  onChange={e => setFormData({ ...formData, original_currency: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {currencies.map(c => (
                    <option key={c.code} value={c.code}>{c.symbol} {c.name} ({c.code})</option>
                  ))}
                </select>
              </div>

              {formData.original_currency !== 'CNY' && (
                <div className="bg-blue-50 p-3 rounded-lg text-sm text-blue-700">
                  <div className="font-medium mb-1">💱 汇率换算</div>
                  <div>原始金额: {formData.original_amount || formData.amount} {formData.original_currency}</div>
                  <div>本位币金额: {formatCurrency(Math.round(parseFloat(formData.amount || '0') * 100))}</div>
                </div>
              )}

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
                <label className="block text-sm font-medium text-gray-700 mb-1">日期</label>
                <input
                  type="date"
                  required
                  value={formData.transaction_date}
                  onChange={e => setFormData({ ...formData, transaction_date: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">账户</label>
                <select
                  required
                  value={formData.account_id}
                  onChange={e => setFormData({ ...formData, account_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">选择账户</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.icon} {acc.name} ({formatCurrency(acc.current_balance)})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                <textarea
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  placeholder="添加备注（可选）"
                  rows={2}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">附件</label>
                <div
                  className="border-2 border-dashed border-gray-300 rounded-lg p-4 text-center hover:border-blue-400 transition-colors cursor-pointer"
                  onClick={() => document.getElementById('file-upload')?.click()}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault();
                    handleFileUpload(e.dataTransfer.files);
                  }}
                >
                  <div className="text-2xl mb-2">📎</div>
                  <div className="text-sm text-gray-500">点击或拖拽文件到此处上传</div>
                  <input
                    id="file-upload"
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx"
                    className="hidden"
                    onChange={(e) => e.target.files && handleFileUpload(e.target.files)}
                  />
                </div>
                {attachments.length > 0 && (
                  <div className="mt-3 grid grid-cols-4 gap-2">
                    {attachments.map((att, index) => (
                      <div key={index} className="relative group">
                        {att.type?.startsWith('image/') ? (
                          <img
                            src={att.base64 ? `data:${att.type};base64,${att.base64}` : URL.createObjectURL(att.file)}
                            alt={att.name}
                            className="w-full h-16 object-cover rounded cursor-pointer"
                            onClick={() => setPreviewAttachment(att)}
                          />
                        ) : (
                          <div className="w-full h-16 bg-gray-100 rounded flex items-center justify-center text-2xl">
                            📄
                          </div>
                        )}
                        <button
                          type="button"
                          onClick={() => handleRemoveAttachment(index)}
                          className="absolute -top-1 -right-1 w-5 h-5 bg-red-500 text-white rounded-full text-xs opacity-0 group-hover:opacity-100 transition-opacity"
                        >
                          ×
                        </button>
                        <div className="text-xs text-gray-500 truncate mt-1">{att.name}</div>
                      </div>
                    ))}
                  </div>
                )}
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

      {previewAttachment && (
        <div className="fixed inset-0 bg-black bg-opacity-80 flex items-center justify-center z-60"
          onClick={() => setPreviewAttachment(null)}>
          <div className="max-w-4xl max-h-[90vh] p-4">
            {previewAttachment.type?.startsWith('image/') ? (
              <img
                src={previewAttachment.base64 ? `data:${previewAttachment.type};base64,${previewAttachment.base64}` : URL.createObjectURL(previewAttachment.file)}
                alt={previewAttachment.name}
                className="max-w-full max-h-full rounded"
              />
            ) : (
              <div className="bg-white p-8 rounded-xl text-center">
                <div className="text-4xl mb-4">📄</div>
                <div className="font-medium text-gray-800">{previewAttachment.name}</div>
                <div className="text-sm text-gray-500 mt-2">此文件类型不支持预览</div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default Transactions;
