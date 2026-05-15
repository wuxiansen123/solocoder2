import React, { useEffect, useState } from 'react';
import { RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar, ResponsiveContainer } from 'recharts';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { interviewAPI } from '../services/api';
import { Interview } from '../types';

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const [recentInterviews, setRecentInterviews] = useState<Interview[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchInterviews = async () => {
      try {
        const response = await interviewAPI.list(1, 5);
        setRecentInterviews(response.data.data.interviews);
      } catch (error) {
        console.error('Failed to fetch interviews:', error);
      } finally {
        setLoading(false);
      }
    };

    fetchInterviews();
  }, []);

  const radarData = user?.average_score
    ? [
        { subject: '内容完整', score: user.average_score * 8, fullMark: 10 },
        { subject: '逻辑清晰', score: user.average_score * 8, fullMark: 10 },
        { subject: '专业深度', score: user.average_score * 8, fullMark: 10 },
        { subject: '表达流畅', score: user.average_score * 8, fullMark: 10 },
      ]
    : [
        { subject: '内容完整', score: 0, fullMark: 10 },
        { subject: '逻辑清晰', score: 0, fullMark: 10 },
        { subject: '专业深度', score: 0, fullMark: 10 },
        { subject: '表达流畅', score: 0, fullMark: 10 },
      ];

  const getInterviewTypeLabel = (type: string) => {
    const labels: Record<string, string> = {
      technical: '技术面试',
      behavioral: '行为面试',
      general: '通用面试',
    };
    return labels[type] || type;
  };

  const getStatusLabel = (status: string) => {
    const labels: Record<string, { text: string; color: string } = {
      pending: { text: '待开始', color: 'bg-yellow-100 text-yellow-800' },
      ongoing: { text: '进行中', color: 'bg-blue-100 text-blue-800' },
      completed: { text: '已完成', color: 'bg-green-100 text-green-800' },
    };
    return labels[status] || { text: status, color: 'bg-gray-100 text-gray-800' };
  };

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-r from-blue-600 to-indigo-600 rounded-2xl p-8 text-white">
        <h1 className="text-3xl font-bold mb-2">欢迎回来，{user?.nickname}！</h1>
        <p className="text-blue-100">准备好提升您的面试技巧了吗？</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-500 text-sm">面试总次数</p>
              <p className="text-3xl font-bold text-gray-900">{user?.total_interviews || 0}</p>
            </div>
            <div className="text-4xl">📊</div>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-gray-500 text-sm">平均得分</p>
              <p className="text-3xl font-bold text-blue-600">
                {(user?.average_score || 0).toFixed(1)}
              </p>
            </div>
            <div className="text-4xl">⭐</div>
          </div>
        </div>

        <Link
          to="/create-interview"
          className="bg-gradient-to-r from-blue-500 to-indigo-500 rounded-xl shadow-sm p-6 border border-transparent cursor-pointer hover:from-blue-600 hover:to-indigo-600 transition-colors"
        >
          <div className="flex items-center justify-between text-white">
            <div>
              <p className="text-blue-100 text-sm">开始新面试</p>
              <p className="text-xl font-bold">立即开始 →</p>
            </div>
            <div className="text-4xl">🚀</div>
          </div>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">能力雷达图</h2>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart cx="50%" cy="50%" outerRadius="80%" data={radarData}>
                <PolarGrid />
                <PolarAngleAxis dataKey="subject" />
                <PolarRadiusAxis angle={30} domain={[0, 10]} />
                <Radar
                  name="得分"
                  dataKey="score"
                  stroke="#3b82f6"
                  fill="#3b82f6"
                  fillOpacity={0.6}
                />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white rounded-xl shadow-sm p-6 border border-gray-100">
          <h2 className="text-xl font-semibold text-gray-900 mb-4">最近面试记录</h2>
          {loading ? (
            <div className="text-center py-8 text-gray-500">加载中...</div>
          ) : recentInterviews.length === 0 ? (
            <div className="text-center py-8">
              <p className="text-gray-500 mb-4">暂无面试记录</p>
              <Link
                to="/create-interview"
                className="text-blue-600 hover:text-blue-700 font-medium"
              >
                创建您的第一次面试 →
              </Link>
            </div>
          ) : (
            <div className="space-y-4">
              {recentInterviews.map((interview) => (
                <Link
                  key={interview.id}
                  to={
                    interview.status === 'completed'
                      ? `/interviews/${interview.id}/report`
                      : interview.status === 'ongoing'
                      ? `/interviews/${interview.id}/chat`
                      : `/interviews/${interview.id}`
                  }
                  className="block p-4 border border-gray-200 rounded-lg hover:border-blue-300 hover:bg-blue-50 transition-colors"
                >
                  <div className="flex items-center justify-between">
                    <div>
                      <h3 className="font-medium text-gray-900">{interview.target_position}</h3>
                      <p className="text-sm text-gray-500">
                        {getInterviewTypeLabel(interview.interview_type)}
                      </p>
                    </div>
                    <span
                      className={`px-3 py-1 rounded-full text-xs font-medium ${getStatusLabel(interview.status).color}`}
                    >
                      {getStatusLabel(interview.status).text}
                    </span>
                  </div>
                  {interview.status === 'completed' && (
                    <div className="mt-2 text-sm text-blue-600">
                      得分: {interview.current_score.toFixed(1)}
                    </div>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default Dashboard;
