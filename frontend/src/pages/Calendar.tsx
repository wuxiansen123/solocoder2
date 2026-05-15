import React, { useState, useEffect } from 'react';
import { Calendar as CalendarIcon, Plus, Trash2, Clock, AlertCircle } from 'lucide-react';
import { calendarApi } from '../services/api';

const Calendar: React.FC = () => {
  const [blackouts, setBlackouts] = useState<any[]>([]);
  const [events, setEvents] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreateModal, setShowCreateModal] = useState(false);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [blackoutsRes, eventsRes] = await Promise.all([
        calendarApi.listBlackouts(),
        calendarApi.getEvents(),
      ]);
      setBlackouts(blackoutsRes.data.data || []);
      setEvents(eventsRes.data.data?.tasks || []);
    } catch (error) {
      console.error('Failed to load calendar data:', error);
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteBlackout = async (id: number) => {
    if (!confirm('确定删除此黑名单时段吗？')) return;
    try {
      await calendarApi.deleteBlackout(id);
      alert('已删除');
      loadData();
    } catch (error) {
      alert('删除失败');
    }
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-2xl font-bold text-gray-800">日历调度</h1>
        <button
          onClick={() => setShowCreateModal(true)}
          className="flex items-center space-x-2 px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
        >
          <Plus size={20} />
          <span>添加黑名单时段</span>
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center space-x-2">
            <CalendarIcon size={20} className="text-blue-600" />
            <span>任务日历</span>
          </h2>
          
          <div className="space-y-4">
            {events.slice(0, 10).map((task: any, index: number) => (
              <div key={index} className="flex items-center justify-between p-4 bg-gray-50 rounded-lg">
                <div className="flex items-center space-x-3">
                  <div className="w-2 h-10 bg-blue-500 rounded-full" />
                  <div>
                    <h3 className="font-medium text-gray-800">{task.name || '未命名任务'}</h3>
                    <p className="text-sm text-gray-500">类型: {task.type || 'N/A'}</p>
                  </div>
                </div>
                <div className="text-right">
                  <span className="text-sm text-gray-600">任务ID: {task.id}</span>
                </div>
              </div>
            ))}
            {events.length === 0 && (
              <p className="text-center text-gray-500 py-8">暂无任务执行记录</p>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6">
          <h2 className="text-lg font-semibold text-gray-800 mb-4 flex items-center space-x-2">
            <AlertCircle size={20} className="text-yellow-600" />
            <span>黑名单时段 ({blackouts.length})</span>
          </h2>
          
          <div className="space-y-3">
            {blackouts.map((blackout: any) => (
              <div key={blackout.id} className="p-4 bg-yellow-50 rounded-lg border border-yellow-200">
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center space-x-2 mb-2">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${
                        blackout.type === 'daily' ? 'bg-blue-100 text-blue-800' :
                        blackout.type === 'weekly' ? 'bg-green-100 text-green-800' :
                        blackout.type === 'monthly' ? 'bg-purple-100 text-purple-800' :
                        blackout.type === 'once' ? 'bg-orange-100 text-orange-800' :
                        'bg-gray-100 text-gray-800'
                      }`}>
                        {blackout.type === 'daily' ? '每日' :
                         blackout.type === 'weekly' ? '每周' :
                         blackout.type === 'monthly' ? '每月' :
                         blackout.type === 'once' ? '单次' : blackout.type}
                      </span>
                    </div>
                    {blackout.start_time && blackout.end_time && (
                      <p className="text-sm text-gray-600 flex items-center space-x-1">
                        <Clock size={14} />
                        <span>{blackout.start_time} - {blackout.end_time}</span>
                      </p>
                    )}
                    {blackout.start_date && (
                      <p className="text-sm text-gray-600 mt-1">
                        {new Date(blackout.start_date).toLocaleDateString()}
                        {blackout.end_date && ` - ${new Date(blackout.end_date).toLocaleDateString()}`}
                      </p>
                    )}
                    {blackout.description && (
                      <p className="text-sm text-gray-500 mt-1">{blackout.description}</p>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteBlackout(blackout.id)}
                    className="p-1.5 text-red-500 hover:bg-red-100 rounded-lg"
                  >
                    <Trash2 size={16} />
                  </button>
                </div>
              </div>
            ))}
            {blackouts.length === 0 && (
              <p className="text-center text-gray-500 py-8">暂无黑名单时段</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};

export default Calendar;
