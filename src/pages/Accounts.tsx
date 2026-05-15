import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

const accountTypes = [
  { value: 'cash', label: '现金', icon: '💵' },
  { value: 'bank', label: '银行卡', icon: '💳' },
  { value: 'credit_card', label: '信用卡', icon: '💳' },
  { value: 'alipay', label: '支付宝', icon: '📱' },
  { value: 'wechat', label: '微信支付', icon: '💬' },
  { value: 'investment', label: '投资账户', icon: '📈' }
];

const Accounts: React.FC = () => {
  const { currentBook, accounts, refreshAccounts } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [editingAccount, setEditingAccount] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    type: 'cash' as any,
    initial_balance: '',
    icon: '💵'
  });
  const [transferData, setTransferData] = useState({
    from_account_id: '',
    to_account_id: '',
    amount: '',
    date: new Date().toISOString().slice(0, 10),
    notes: ''
  });

  const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat('zh-CN', {
      style: 'currency',
      currency: 'CNY',
      minimumFractionDigits: 2
    }).format(amount / 100);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook) return;

    const data = {
      ...formData,
      book_id: currentBook.id,
      initial_balance: Math.round(parseFloat(formData.initial_balance || '0') * 100)
    };

    let response;
    if (editingAccount) {
      response = await window.electronAPI.accounts.update(editingAccount.id, data);
    } else {
      response = await window.electronAPI.accounts.create(data);
    }

    if (response.success) {
      setShowModal(false);
      setEditingAccount(null);
      resetForm();
      refreshAccounts();
    }
  };

  const handleTransfer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentBook) return;

    const response = await window.electronAPI.accounts.transfer({
      ...transferData,
      book_id: currentBook.id,
      amount: Math.round(parseFloat(transferData.amount) * 100),
      from_account_id: parseInt(transferData.from_account_id),
      to_account_id: parseInt(transferData.to_account_id)
    });

    if (response.success) {
      setShowTransferModal(false);
      refreshAccounts();
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('确定要删除这个账户吗？相关的交易记录也会被删除。')) {
      const response = await window.electronAPI.accounts.delete(id);
      if (response.success) {
        refreshAccounts();
      }
    }
  };

  const resetForm = () => {
    setFormData({ name: '', type: 'cash', initial_balance: '', icon: '💵' });
  };

  const totalBalance = accounts.reduce((sum, acc) => sum + acc.current_balance, 0);

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">账户管理</h1>
        <div className="flex gap-3">
          <button
            onClick={() => setShowTransferModal(true)}
            className="px-4 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors flex items-center gap-2"
          >
            <span>🔄</span>
            <span>转账</span>
          </button>
          <button
            onClick={() => {
              setEditingAccount(null);
              resetForm();
              setShowModal(true);
            }}
            className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2"
          >
            <span>➕</span>
            <span>添加账户</span>
          </button>
        </div>
      </div>

      <div className="bg-gradient-to-r from-blue-500 to-blue-600 rounded-xl p-6 mb-6 text-white">
        <div className="text-sm opacity-80 mb-2">总余额</div>
        <div className="text-3xl font-bold">{formatCurrency(totalBalance)}</div>
        <div className="text-sm opacity-80 mt-2">共 {accounts.length} 个账户</div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {accounts.map(account => (
          <div key={account.id} className="bg-white rounded-xl p-6 shadow-sm hover:shadow-md transition-shadow">
            <div className="flex items-start justify-between mb-4">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 bg-gray-100 rounded-xl flex items-center justify-center text-2xl">
                  {account.icon}
                </div>
                <div>
                  <div className="font-semibold text-gray-800">{account.name}</div>
                  <div className="text-sm text-gray-500">
                    {accountTypes.find(t => t.value === account.type)?.label || account.type}
                  </div>
                </div>
              </div>
              <div className="flex gap-1">
                <button
                  onClick={() => {
                    setEditingAccount(account);
                    setFormData({
                      name: account.name,
                      type: account.type,
                      initial_balance: (account.initial_balance / 100).toString(),
                      icon: account.icon
                    });
                    setShowModal(true);
                  }}
                  className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded transition-colors"
                >
                  ✏️
                </button>
                <button
                  onClick={() => handleDelete(account.id)}
                  className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors"
                >
                  🗑️
                </button>
              </div>
            </div>
            <div className="text-2xl font-bold text-gray-800">
              {formatCurrency(account.current_balance)}
            </div>
            <div className="text-sm text-gray-500 mt-1">
              初始余额: {formatCurrency(account.initial_balance)}
            </div>
          </div>
        ))}

        {accounts.length === 0 && (
          <div className="col-span-full bg-white rounded-xl p-12 text-center text-gray-400">
            <div className="text-4xl mb-4">💳</div>
            <div>暂无账户</div>
            <div className="text-sm mt-2">点击右上角按钮添加第一个账户</div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-6">
              {editingAccount ? '编辑账户' : '添加账户'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">账户名称</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="例如：微信钱包"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">账户类型</label>
                <select
                  value={formData.type}
                  onChange={e => {
                    const type = accountTypes.find(t => t.value === e.target.value);
                    setFormData({ ...formData, type: e.target.value, icon: type?.icon || '💵' });
                  }}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  {accountTypes.map(type => (
                    <option key={type.value} value={type.value}>{type.icon} {type.label}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">初始余额</label>
                <input
                  type="number"
                  step="0.01"
                  value={formData.initial_balance}
                  onChange={e => setFormData({ ...formData, initial_balance: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">图标</label>
                <div className="flex gap-2 flex-wrap">
                  {['💵', '💳', '🏦', '📱', '💬', '📈', '💰', '🏠', '🚗'].map(icon => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setFormData({ ...formData, icon })}
                      className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl transition-colors ${
                        formData.icon === icon ? 'bg-blue-100 ring-2 ring-blue-500' : 'bg-gray-100 hover:bg-gray-200'
                      }`}
                    >
                      {icon}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => {
                    setShowModal(false);
                    setEditingAccount(null);
                  }}
                  className="flex-1 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  {editingAccount ? '保存修改' : '添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {showTransferModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-6">账户转账</h2>
            <form onSubmit={handleTransfer} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">转出账户</label>
                <select
                  required
                  value={transferData.from_account_id}
                  onChange={e => setTransferData({ ...transferData, from_account_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">选择账户</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.icon} {acc.name} ({formatCurrency(acc.current_balance)})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">转入账户</label>
                <select
                  required
                  value={transferData.to_account_id}
                  onChange={e => setTransferData({ ...transferData, to_account_id: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="">选择账户</option>
                  {accounts.map(acc => (
                    <option key={acc.id} value={acc.id}>{acc.icon} {acc.name} ({formatCurrency(acc.current_balance)})</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">转账金额</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  value={transferData.amount}
                  onChange={e => setTransferData({ ...transferData, amount: e.target.value })}
                  placeholder="0.00"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none text-lg font-medium"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">转账日期</label>
                <input
                  type="date"
                  required
                  value={transferData.date}
                  onChange={e => setTransferData({ ...transferData, date: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">备注</label>
                <textarea
                  value={transferData.notes}
                  onChange={e => setTransferData({ ...transferData, notes: e.target.value })}
                  placeholder="添加备注（可选）"
                  rows={2}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none"
                />
              </div>

              <div className="flex gap-3 pt-4">
                <button
                  type="button"
                  onClick={() => setShowTransferModal(false)}
                  className="flex-1 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-green-500 text-white rounded-lg hover:bg-green-600 transition-colors"
                >
                  确认转账
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Accounts;
