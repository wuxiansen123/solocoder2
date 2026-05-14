import React from 'react';
import { SaveStatus } from '../../types';
import { Check, Loader2, AlertCircle } from 'lucide-react';

interface SaveIndicatorProps {
  status: SaveStatus;
}

export function SaveIndicator({ status }: SaveIndicatorProps) {
  const statusConfig = {
    saved: {
      icon: Check,
      text: '已保存',
      color: 'text-green-600',
    },
    saving: {
      icon: Loader2,
      text: '保存中...',
      color: 'text-blue-600',
    },
    unsaved: {
      icon: AlertCircle,
      text: '未保存',
      color: 'text-orange-600',
    },
  };

  const config = statusConfig[status];
  const Icon = config.icon;

  return (
    <div className="flex items-center gap-2 px-4 py-2 bg-white border-t border-gray-200">
      <Icon className={`w-4 h-4 ${config.color} ${status === 'saving' ? 'animate-spin' : ''}`} />
      <span className={`text-sm ${config.color}`}>{config.text}</span>
    </div>
  );
}
