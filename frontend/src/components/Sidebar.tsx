import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { 
  LayoutDashboard, 
  ListTodo, 
  GitBranch, 
  Server, 
  AlertTriangle, 
  Calendar, 
  Building2, 
  Settings,
  Inbox
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const Sidebar: React.FC = () => {
  const location = useLocation();
  const { isSuperAdmin } = useAuth();

  const menuItems = [
    { path: '/dashboard', icon: LayoutDashboard, label: '仪表盘' },
    { path: '/tasks', icon: ListTodo, label: '任务管理' },
    { path: '/workflows', icon: GitBranch, label: '工作流' },
    { path: '/workers', icon: Server, label: 'Worker' },
    { path: '/dead-letter', icon: Inbox, label: '死信队列' },
    { path: '/alerts', icon: AlertTriangle, label: '告警管理' },
    { path: '/calendar', icon: Calendar, label: '日历调度' },
    ...(isSuperAdmin ? [{ path: '/tenants', icon: Building2, label: '租户管理' }] : []),
  ];

  return (
    <aside className="w-64 bg-gray-900 text-white flex flex-col">
      <div className="p-4 border-b border-gray-800">
        <h1 className="text-xl font-bold">任务调度平台</h1>
      </div>
      <nav className="flex-1 p-4 space-y-2">
        {menuItems.map((item) => (
          <Link
            key={item.path}
            to={item.path}
            className={`flex items-center space-x-3 px-4 py-3 rounded-lg transition-colors ${
              location.pathname === item.path
                ? 'bg-blue-600 text-white'
                : 'text-gray-300 hover:bg-gray-800'
            }`}
          >
            <item.icon size={20} />
            <span>{item.label}</span>
          </Link>
        ))}
      </nav>
    </aside>
  );
};

export default Sidebar;
