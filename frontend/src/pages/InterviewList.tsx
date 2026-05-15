import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { interviewAPI } from '../services/api';
import { Interview } from '../types';

const InterviewList: React.FC = () => {
  const [interviews, setInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [statusFilter, setStatusFilter] = useState<string>('');

  const perPage = 10;

  useEffect(() => {
    const fetchInterviews = async () => {
      try {
        const response = await interviewAPI.list(page, perPage, statusFilter || undefined);
        setInterviews(response.data.data.interviews);
        setTotal(response.data.data.total);
      } catch (error) {
        console.error('Failed to fetch interviews:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchInterviews();
  }, [page, statusFilter]);

  const getInterviewTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      technical: '技术面试',
      behavioral: '行为面试',
      general: '通用面试',
    };
    return labels[type] || type;
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, { text: string; color: string }> = {
      pending: { text: '待开始', color: 'bg-yellow-100 text-yellow-700' },
      ongoing: { text: '进行中', color: 'bg-blue-100 text-blue-700' },
      completed: { text: '已完成', color: 'bg-green-100 text-green-700' },
    };
    return labels[status] || { text: status, color: 'bg-gray-100 text-gray-700' };
  };

  const totalPages = Math.ceil(total / perPage);

  if (loading && interviews.length === 0) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="text-gray-500">加载中...</div>
      </div>
    );
  }

  return (
    <div className="max-w-5xl mx-auto">
      <div className="flex items-center justify-between mb-8">
        <h1 className="text-3xl font-bold text-gray-900">面试记录</h1>
        <Link
          to="/create-interview"
          className="px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
        >
          + 创建新面试
        </Link>
      </div>

      <div className="bg-white rounded-xl shadow-sm border border-gray-100 mb-6 p-4">
        <div className="flex items-center gap-4">
          <span className="text-sm text-gray-600">筛选：</span>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500 text-sm"
          >
            <option value="">全部状态</option>
            <option value="pending">待开始</option>
            <option value="ongoing">进行中</option>
            <option value="completed">已完成</option>
          </select>
        </div>
      </div>

      {interviews.length === 0 ? (
        <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-12 text-center">
          <div className="text-6xl mb-4">📋</div>
          <h2 className="text-xl font-semibold text-gray-900 mb-2">暂无面试记录</h2>
          <p className="text-gray-500 mb-6">创建您的第一个模拟面试，开始提升面试能力</p>
          <Link
            to="/create-interview"
            className="inline-block px-6 py-2 bg-blue-600 text-white font-medium rounded-lg hover:bg-blue-700 focus:outline-none focus:ring-2 focus:ring-offset-2 focus:ring-blue-500 transition-colors"
          >
            创建面试
          </Link>
        </div>
      ) : (
        <>
          <div className="space-y-4 mb-6">
            {interviews.map((interview) => (
              <Link
                key={interview.id}
                to={
                  interview.status === 'completed'
                    ? `/interviews/${interview.id}/report`
                    : interview.status === 'ongoing'
                    ? `/interviews/${interview.id}/chat`
                    : `/interviews/${interview.id}`
                }
                className="block bg-white rounded-xl shadow-sm border border-gray-100 p-6 hover:border-blue-300 hover:shadow-md transition-all"
              >
                <div className="flex items-start justify-between">
                  <div className="flex-1">
                    <div className="flex items-center gap-3 mb-2">
                      <h3 className="text-lg font-semibold text-gray-900">{interview.target_position}</h3>
                      <span
                        className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusLabel(interview.status).color}`}
                      >
                        {getStatusLabel(interview.status).text}
                      </span>
                      <span className="px-3 py-1 bg-gray-100 text-gray-700 rounded-full text-xs font-medium">
                        {getInterviewTypeLabel(interview.interview_type)}
                      </span>
                    </div>
                    <div className="flex items-center gap-6 text-sm text-gray-500">
                      <span>题目：{interview.completed_questions}/{interview.total_questions}</span>
                      {interview.status === 'completed' && (
                        <span className="text-blue-600 font-medium">得分：{interview.current_score.toFixed(1)}</span>
                      )}
                      <span>创建时间：{new Date(interview.created_at).toLocaleString()}</span>
                    </div>
                  </div>
                  <div className="text-gray-400">→</div>
                </div>
              </Link>
            ))}
          </div>

          {totalPages > 1 && (
            <div className="flex items-center justify-center gap-2">
              <button
                onClick={() => setPage(p => Math.max(1, p - 1))}
                disabled={page === 1}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                上一页
              </button>
              <span className="text-sm text-gray-600">
                第 {page} / {totalPages} 页
              </span>
              <button
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}
                disabled={page === totalPages}
                className="px-4 py-2 border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
              >
                下一页
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
};

export default InterviewList;
