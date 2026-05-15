import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const { currentBook, books, setCurrentBook } = useApp();
  const [showBookMenu, setShowBookMenu] = useState(false);

  const navItems = [
    { path: '/', label: '仪表盘', icon: '📊' },
    { path: '/transactions', label: '交易记录', icon: '📝' },
    { path: '/accounts', label: '账户管理', icon: '💳' },
    { path: '/budgets', label: '预算管理', icon: '💰' },
    { path: '/scheduled', label: '周期性交易', icon: '🔄' },
    { path: '/reports', label: '财务报表', icon: '📈' },
    { path: '/import-export', label: '导入导出', icon: '📂' },
    { path: '/backup', label: '备份设置', icon: '💾' },
  ];

  return (
    <div className="flex h-screen bg-gray-100">
      <aside className="w-64 bg-white shadow-lg flex flex-col">
        <div className="p-4 border-b">
          <div className="relative">
            <button
              onClick={() => setShowBookMenu(!showBookMenu)}
              className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-gray-100 transition-colors"
            >
              <div
                className="w-10 h-10 rounded-lg flex items-center justify-center text-white text-xl"
                style={{ backgroundColor: currentBook?.cover_color || '#3B82F6' }}
              >
                {currentBook?.cover_icon || '📒'}
              </div>
              <div className="flex-1 text-left">
                <div className="font-semibold text-gray-800">{currentBook?.name || '选择账本'}</div>
                <div className="text-sm text-gray-500">{books.length} 个账本</div>
              </div>
              <span className="text-gray-400">▼</span>
            </button>
            
            {showBookMenu && (
              <div className="absolute top-full left-0 right-0 mt-2 bg-white border rounded-lg shadow-lg z-50">
                {books.map(book => (
                  <button
                    key={book.id}
                    onClick={() => {
                      setCurrentBook(book);
                      setShowBookMenu(false);
                    }}
                    className="w-full flex items-center gap-3 p-3 hover:bg-gray-50 transition-colors"
                  >
                    <div
                      className="w-8 h-8 rounded flex items-center justify-center text-white"
                      style={{ backgroundColor: book.cover_color }}
                    >
                      {book.cover_icon}
                    </div>
                    <span className="text-gray-700">{book.name}</span>
                  </button>
                ))}
                <Link
                  to="/books"
                  onClick={() => setShowBookMenu(false)}
                  className="flex items-center gap-2 p-3 text-blue-600 hover:bg-blue-50 transition-colors"
                >
                  <span>➕</span>
                  <span>管理账本</span>
                </Link>
              </div>
            )}
          </div>
        </div>

        <nav className="flex-1 p-4">
          <ul className="space-y-2">
            {navItems.map(item => (
              <li key={item.path}>
                <Link
                  to={item.path}
                  className={`flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                    location.pathname === item.path
                      ? 'bg-blue-500 text-white'
                      : 'text-gray-700 hover:bg-gray-100'
                  }`}
                >
                  <span className="text-xl">{item.icon}</span>
                  <span>{item.label}</span>
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <div className="p-4 border-t">
          <div className="text-sm text-gray-500 text-center">
            个人财务管家 v1.0
          </div>
        </div>
      </aside>

      <main className="flex-1 overflow-auto">
        {children}
      </main>
    </div>
  );
};

export default Layout;
