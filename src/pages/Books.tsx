import React, { useState } from 'react';
import { useApp } from '../context/AppContext';

const coverColors = [
  '#3B82F6', '#10B981', '#F59E0B', '#EF4444', '#8B5CF6',
  '#EC4899', '#06B6D4', '#84CC16', '#F97316', '#6366F1'
];
const coverIcons = ['📒', '💰', '🏠', '✈️', '💼', '🎓', '👨‍👩‍👧', '🚗', '💳', '📱'];

const Books: React.FC = () => {
  const { books, currentBook, setCurrentBook, refreshBooks } = useApp();
  const [showModal, setShowModal] = useState(false);
  const [editingBook, setEditingBook] = useState<any>(null);
  const [formData, setFormData] = useState({
    name: '',
    currency: 'CNY',
    initial_balance: '',
    cover_color: '#3B82F6',
    cover_icon: '📒'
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

    const data = {
      ...formData,
      initial_balance: Math.round(parseFloat(formData.initial_balance || '0') * 100)
    };

    let response;
    if (editingBook) {
      response = await window.electronAPI.books.update(editingBook.id, data);
    } else {
      response = await window.electronAPI.books.create(data);
    }

    if (response.success) {
      setShowModal(false);
      setEditingBook(null);
      resetForm();
      refreshBooks();
    }
  };

  const handleDelete = async (id: number) => {
    if (confirm('确定要删除这个账本吗？所有相关数据（包括账户、交易、预算等）都会被删除。此操作不可恢复。')) {
      const response = await window.electronAPI.books.delete(id, false);
      if (response.success) {
        refreshBooks();
      }
    }
  };

  const resetForm = () => {
    setFormData({
      name: '',
      currency: 'CNY',
      initial_balance: '',
      cover_color: '#3B82F6',
      cover_icon: '📒'
    });
  };

  return (
    <div className="p-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-800">账本管理</h1>
        <button
          onClick={() => {
            setEditingBook(null);
            resetForm();
            setShowModal(true);
          }}
          className="px-4 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors flex items-center gap-2"
        >
          <span>➕</span>
          <span>添加账本</span>
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
        {books.map(book => (
          <div
            key={book.id}
            className={`rounded-xl overflow-hidden shadow-sm hover:shadow-md transition-all cursor-pointer ${
              currentBook?.id === book.id ? 'ring-2 ring-blue-500 ring-offset-2' : ''
            }`}
            onClick={() => setCurrentBook(book)}
          >
            <div
              className="h-24 p-4 flex items-end"
              style={{ backgroundColor: book.cover_color }}
            >
              <span className="text-4xl text-white">{book.cover_icon}</span>
            </div>
            <div className="bg-white p-4">
              <div className="flex items-start justify-between mb-2">
                <div>
                  <div className="font-semibold text-gray-800 text-lg">{book.name}</div>
                  <div className="text-sm text-gray-500">{book.currency}</div>
                </div>
                {currentBook?.id === book.id && (
                  <span className="px-2 py-1 bg-blue-100 text-blue-600 text-xs rounded-full">
                    当前
                  </span>
                )}
              </div>
              
              <div className="text-sm text-gray-500 mb-4">
                创建于 {new Date(book.created_at).toLocaleDateString('zh-CN')}
              </div>

              <div className="flex gap-2">
                <button
                  onClick={e => {
                    e.stopPropagation();
                    setEditingBook(book);
                    setFormData({
                      name: book.name,
                      currency: book.currency,
                      initial_balance: (book.initial_balance / 100).toString(),
                      cover_color: book.cover_color,
                      cover_icon: book.cover_icon
                    });
                    setShowModal(true);
                  }}
                  className="flex-1 py-2 text-sm text-blue-600 bg-blue-50 rounded-lg hover:bg-blue-100 transition-colors"
                >
                  编辑
                </button>
                <button
                  onClick={e => {
                    e.stopPropagation();
                    handleDelete(book.id);
                  }}
                  className="flex-1 py-2 text-sm text-red-600 bg-red-50 rounded-lg hover:bg-red-100 transition-colors"
                >
                  删除
                </button>
              </div>
            </div>
          </div>
        ))}

        {books.length === 0 && (
          <div className="col-span-full bg-white rounded-xl p-12 text-center text-gray-400">
            <div className="text-4xl mb-4">📒</div>
            <div>暂无账本</div>
            <div className="text-sm mt-2">点击右上角按钮创建第一个账本</div>
          </div>
        )}
      </div>

      {showModal && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-xl font-bold text-gray-800 mb-6">
              {editingBook ? '编辑账本' : '添加账本'}
            </h2>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">账本名称</label>
                <input
                  type="text"
                  required
                  value={formData.name}
                  onChange={e => setFormData({ ...formData, name: e.target.value })}
                  placeholder="例如：个人账本"
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">货币类型</label>
                <select
                  value={formData.currency}
                  onChange={e => setFormData({ ...formData, currency: e.target.value })}
                  className="w-full px-3 py-2 border rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                >
                  <option value="CNY">人民币 (CNY)</option>
                  <option value="USD">美元 (USD)</option>
                  <option value="EUR">欧元 (EUR)</option>
                  <option value="JPY">日元 (JPY)</option>
                  <option value="GBP">英镑 (GBP)</option>
                </select>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">封面颜色</label>
                <div className="flex gap-2 flex-wrap">
                  {coverColors.map(color => (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setFormData({ ...formData, cover_color: color })}
                      className={`w-10 h-10 rounded-lg transition-transform ${
                        formData.cover_color === color ? 'ring-2 ring-offset-2 ring-gray-400 scale-110' : ''
                      }`}
                      style={{ backgroundColor: color }}
                    />
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">封面图标</label>
                <div className="flex gap-2 flex-wrap">
                  {coverIcons.map(icon => (
                    <button
                      key={icon}
                      type="button"
                      onClick={() => setFormData({ ...formData, cover_icon: icon })}
                      className={`w-10 h-10 rounded-lg flex items-center justify-center text-xl transition-all ${
                        formData.cover_icon === icon
                          ? 'bg-gray-200 ring-2 ring-offset-2 ring-gray-400 scale-110'
                          : 'bg-gray-100 hover:bg-gray-200'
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
                    setEditingBook(null);
                  }}
                  className="flex-1 py-2 border border-gray-300 text-gray-700 rounded-lg hover:bg-gray-50 transition-colors"
                >
                  取消
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2 bg-blue-500 text-white rounded-lg hover:bg-blue-600 transition-colors"
                >
                  {editingBook ? '保存修改' : '添加'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};

export default Books;
