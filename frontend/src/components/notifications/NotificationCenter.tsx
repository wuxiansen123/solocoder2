import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Check, CheckAll, X, MessageSquare, Share2, Shield, Trash2, Users, ChevronRight } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { Notification } from '../../types';
import { Avatar } from '../ui/Avatar';

interface NotificationCenterProps {
  currentUserId: string;
}

export function NotificationCenter({ currentUserId }: NotificationCenterProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[]>([]);
  const [loading, setLoading] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);

  const getNotificationIcon = (type: Notification['notification_type']) => {
    switch (type) {
      case 'mention':
        return <MessageSquare className="w-5 h-5 text-blue-500" />;
      case 'comment_reply':
        return <MessageSquare className="w-5 h-5 text-green-500" />;
      case 'document_share':
        return <Share2 className="w-5 h-5 text-purple-500" />;
      case 'permission_change':
        return <Shield className="w-5 h-5 text-orange-500" />;
      case 'document_deleted':
        return <Trash2 className="w-5 h-5 text-red-500" />;
      case 'team_invite':
        return <Users className="w-5 h-5 text-cyan-500" />;
      default:
        return <Bell className="w-5 h-5 text-gray-500" />;
    }
  };

  const formatTime = (dateString: string) => {
    const date = new Date(dateString);
    const now = new Date();
    const diff = now.getTime() - date.getTime();
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(diff / 3600000);
    const days = Math.floor(diff / 86400000);

    if (minutes < 1) return '刚刚';
    if (minutes < 60) return `${minutes}分钟前`;
    if (hours < 24) return `${hours}小时前`;
    if (days < 7) return `${days}天前`;
    return date.toLocaleDateString('zh-CN');
  };

  const fetchUnreadCount = useCallback(async () => {
    try {
      const res = await apiClient.get('/notifications/unread-count');
      if (res.data.success) {
        setUnreadCount(res.data.data.unreadCount || 0);
      }
    } catch (error) {
      console.error('获取未读数量失败:', error);
    }
  }, []);

  const fetchNotifications = useCallback(async (reset: boolean = false) => {
    if (loading) return;
    
    setLoading(true);
    const currentPage = reset ? 1 : page;

    try {
      const res = await apiClient.get(`/notifications?page=${currentPage}&limit=20`);
      if (res.data.success) {
        const newNotifications = res.data.data.notifications || [];
        
        if (reset) {
          setNotifications(newNotifications);
          setPage(2);
        } else {
          setNotifications(prev => [...prev, ...newNotifications]);
          setPage(prev => prev + 1);
        }

        setHasMore(newNotifications.length === 20);
        setUnreadCount(res.data.data.unreadCount || 0);
      }
    } catch (error) {
      console.error('获取通知失败:', error);
    } finally {
      setLoading(false);
    }
  }, [page, loading]);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 30000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount]);

  useEffect(() => {
    if (isOpen && notifications.length === 0) {
      fetchNotifications(true);
    }
  }, [isOpen, notifications.length, fetchNotifications]);

  const markAsRead = async (notificationId: string) => {
    try {
      const res = await apiClient.patch(`/notifications/${notificationId}/read`);
      if (res.data.success) {
        setNotifications(prev =>
          prev.map(n => n.id === notificationId ? { ...n, is_read: true } : n)
        );
        setUnreadCount(prev => Math.max(0, prev - 1));
      }
    } catch (error) {
      console.error('标记已读失败:', error);
    }
  };

  const markAllAsRead = async () => {
    try {
      const res = await apiClient.post('/notifications/read-all');
      if (res.data.success) {
        setNotifications(prev => prev.map(n => ({ ...n, is_read: true })));
        setUnreadCount(0);
      }
    } catch (error) {
      console.error('标记全部已读失败:', error);
    }
  };

  const handleNotificationClick = (notification: Notification) => {
    if (!notification.is_read) {
      markAsRead(notification.id);
    }

    if (notification.action_url) {
      window.location.href = notification.action_url;
    }

    setIsOpen(false);
  };

  const groupByDate = (items: Notification[]) => {
    const groups: Record<string, Notification[]> = {};
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const weekAgo = new Date(today);
    weekAgo.setDate(weekAgo.getDate() - 7);

    for (const item of items) {
      const created = new Date(item.created_at);
      created.setHours(0, 0, 0, 0);

      let groupName = '更早';
      if (created >= today) {
        groupName = '今天';
      } else if (created >= yesterday) {
        groupName = '昨天';
      } else if (created >= weekAgo) {
        groupName = '本周';
      }

      if (!groups[groupName]) {
        groups[groupName] = [];
      }
      groups[groupName].push(item);
    }

    return groups;
  };

  const groupedNotifications = groupByDate(notifications);
  const groupOrder = ['今天', '昨天', '本周', '更早'];

  return (
    <div className="relative">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-full hover:bg-gray-100 transition-colors"
      >
        <Bell className="w-5 h-5 text-gray-600" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 min-w-[18px] h-[18px] bg-red-500 text-white text-xs rounded-full flex items-center justify-center px-1">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div
            className="fixed inset-0 z-40"
            onClick={() => setIsOpen(false)}
          />
          <div className="absolute right-0 top-12 w-96 max-h-[80vh] bg-white rounded-lg shadow-xl border z-50 flex flex-col">
            <div className="flex items-center justify-between p-4 border-b">
              <h3 className="font-semibold">通知中心</h3>
              <div className="flex items-center gap-2">
                {unreadCount > 0 && (
                  <button
                    onClick={markAllAsRead}
                    className="flex items-center gap-1 text-sm text-blue-600 hover:text-blue-700"
                  >
                    <CheckAll className="w-4 h-4" />
                    全部已读
                  </button>
                )}
                <button
                  onClick={() => setIsOpen(false)}
                  className="p-1 rounded hover:bg-gray-100"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="text-center py-12 text-gray-400">
                  <Bell className="w-12 h-12 mx-auto mb-2 opacity-50" />
                  <p>暂无通知</p>
                </div>
              ) : (
                <div>
                  {groupOrder.map(groupName => {
                    const groupItems = groupedNotifications[groupName];
                    if (!groupItems || groupItems.length === 0) return null;

                    return (
                      <div key={groupName}>
                        <div className="px-4 py-2 text-xs font-medium text-gray-500 bg-gray-50">
                          {groupName}
                        </div>
                        {groupItems.map(notification => (
                          <div
                            key={notification.id}
                            onClick={() => handleNotificationClick(notification)}
                            className={`p-4 border-b hover:bg-gray-50 cursor-pointer ${
                              !notification.is_read ? 'bg-blue-50/30' : ''
                            }`}
                          >
                            <div className="flex gap-3">
                              <div className="flex-shrink-0 relative">
                                {getNotificationIcon(notification.notification_type)}
                                {!notification.is_read && (
                                  <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full" />
                                )}
                              </div>
                              <div className="flex-1 min-w-0">
                                <div className="flex items-start justify-between">
                                  <p className="text-sm font-medium text-gray-800">
                                    {notification.title}
                                  </p>
                                  <span className="text-xs text-gray-400 flex-shrink-0 ml-2">
                                    {formatTime(notification.created_at)}
                                  </span>
                                </div>
                                {notification.content && (
                                  <p className="text-sm text-gray-500 mt-1 line-clamp-2">
                                    {notification.content}
                                  </p>
                                )}
                              </div>
                            </div>
                          </div>
                        ))}
                      </div>
                    );
                  })}

                  {hasMore && (
                    <button
                      onClick={() => fetchNotifications(false)}
                      disabled={loading}
                      className="w-full py-3 text-center text-sm text-blue-600 hover:bg-gray-50"
                    >
                      {loading ? '加载中...' : '加载更多'}
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
