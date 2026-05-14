import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { Avatar } from '../ui/Avatar';
import { DropdownMenu } from '../ui/DropdownMenu';
import { FileText, Settings, LogOut, Users, Trash2, Search, ChevronDown } from 'lucide-react';

export function Header() {
  const { state, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  return (
    <header className="bg-white border-b border-gray-200 h-14 px-4 flex items-center justify-between sticky top-0 z-30">
      <div className="flex items-center gap-4">
        <Link to="/dashboard" className="flex items-center gap-2">
          <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
            <FileText className="w-5 h-5 text-white" />
          </div>
          <span className="font-semibold text-gray-900">DocHub</span>
        </Link>
      </div>

      <div className="flex-1 max-w-xl mx-4">
        <Link
          to="/search"
          className="w-full flex items-center gap-2 px-4 py-2 bg-gray-100 rounded-lg text-gray-500 hover:bg-gray-200 transition-colors"
        >
          <Search className="w-4 h-4" />
          <span className="text-sm">搜索文档...</span>
        </Link>
      </div>

      <div className="flex items-center gap-3">
        <DropdownMenu
          items={[
            {
              label: '个人设置',
              icon: <Settings className="w-4 h-4" />,
              onClick: () => navigate('/settings'),
            },
            {
              label: '团队管理',
              icon: <Users className="w-4 h-4" />,
              onClick: () => navigate('/dashboard'),
            },
            {
              label: '回收站',
              icon: <Trash2 className="w-4 h-4" />,
              onClick: () => navigate('/trash'),
            },
            {
              label: '退出登录',
              icon: <LogOut className="w-4 h-4" />,
              onClick: handleLogout,
              danger: true,
            },
          ]}
          trigger={
            <div className="flex items-center gap-2 cursor-pointer hover:bg-gray-100 rounded-lg px-2 py-1 transition-colors">
              <Avatar name={state.user?.name || 'U'} size="sm" src={state.user?.avatar} />
              <ChevronDown className="w-4 h-4 text-gray-500" />
            </div>
          }
        />
      </div>
    </header>
  );
}
