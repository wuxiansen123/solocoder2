import React, { useState, useEffect } from 'react';
import { FileText, TrendingUp, Users, Edit, Calendar, BarChart3, PieChart, Activity } from 'lucide-react';
import { apiClient } from '../../utils/api';
import { TeamAnalytics, PersonalContribution } from '../../types';

interface TeamAnalyticsProps {
  teamId: string;
  currentUserId: string;
}

export function TeamAnalytics({ teamId, currentUserId }: TeamAnalyticsProps) {
  const [data, setData] = useState<TeamAnalytics | null>(null);
  const [personalData, setPersonalData] = useState<PersonalContribution | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchAnalytics();
  }, [teamId, currentUserId]);

  const fetchAnalytics = async () => {
    setLoading(true);
    try {
      const [teamRes, personalRes] = await Promise.all([
        apiClient.get(`/analytics/teams/${teamId}/dashboard`),
        apiClient.get(`/analytics/teams/${teamId}/personal`)
      ]);

      if (teamRes.data.success) {
        setData(teamRes.data.data);
      }
      if (personalRes.data.success) {
        setPersonalData(personalRes.data.data);
      }
    } catch (error) {
      console.error('获取统计数据失败:', error);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ icon: Icon, label, value, trend, color }: {
    icon: any;
    label: string;
    value: number | string;
    trend?: number;
    color: string;
  }) => (
    <div className="bg-white rounded-xl p-6 border">
      <div className="flex items-center justify-between">
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-2xl font-bold mt-1">{value}</p>
          {trend !== undefined && (
            <p className={`text-xs mt-1 ${trend >= 0 ? 'text-green-500' : 'text-red-500'}`}>
              {trend >= 0 ? '↑' : '↓'} {Math.abs(trend)}% vs 上周
            </p>
          )}
        </div>
        <div className={`p-3 rounded-lg ${color}`}>
          <Icon className="w-6 h-6 text-white" />
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center py-20">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-500" />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-semibold mb-1">团队数据仪表盘</h2>
        <p className="text-sm text-gray-500">查看团队文档活跃度和成员贡献统计</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          icon={FileText}
          label="文档总数"
          value={data?.totalDocuments || 0}
          color="bg-blue-500"
        />
        <StatCard
          icon={TrendingUp}
          label="本周新增"
          value={data?.newThisWeek || 0}
          color="bg-green-500"
        />
        <StatCard
          icon={Users}
          label="活跃协作者"
          value={data?.activeContributors || 0}
          color="bg-purple-500"
        />
        <StatCard
          icon={Edit}
          label="总编辑次数"
          value={data?.totalEdits || 0}
          color="bg-orange-500"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl p-6 border">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <BarChart3 className="w-5 h-5 text-blue-500" />
            每日编辑次数趋势（近30天）
          </h3>
          <div className="h-64 flex items-end gap-1">
            {data?.editTrend?.map((day: any, index: number) => (
              <div key={index} className="flex-1 flex flex-col items-center">
                <div
                  className="w-full bg-blue-500/80 rounded-t transition-all hover:bg-blue-600"
                  style={{ height: `${day.count ? Math.max(day.count * 2, 4) : 4}%` }}
                  title={`${day.date}: ${day.count} 次`}
                />
                {index % 5 === 0 && (
                  <span className="text-xs text-gray-400 mt-1 rotate-45 origin-top-left">
                    {day.date?.slice(5)}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 border">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <PieChart className="w-5 h-5 text-green-500" />
            文档类型分布
          </h3>
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className="w-3 h-3 bg-blue-500 rounded" />
                标题 (H1-H3)
              </span>
              <span className="font-medium">{data?.blockDistribution?.heading || 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className="w-3 h-3 bg-green-500 rounded" />
                段落
              </span>
              <span className="font-medium">{data?.blockDistribution?.paragraph || 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className="w-3 h-3 bg-purple-500 rounded" />
                列表
              </span>
              <span className="font-medium">{data?.blockDistribution?.list || 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className="w-3 h-3 bg-orange-500 rounded" />
                代码块
              </span>
              <span className="font-medium">{data?.blockDistribution?.code || 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className="w-3 h-3 bg-pink-500 rounded" />
                图片
              </span>
              <span className="font-medium">{data?.blockDistribution?.image || 0}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-sm flex items-center gap-2">
                <span className="w-3 h-3 bg-cyan-500 rounded" />
                其他
              </span>
              <span className="font-medium">{data?.blockDistribution?.other || 0}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl p-6 border">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <Users className="w-5 h-5 text-purple-500" />
            活跃成员 TOP 10
          </h3>
          <div className="space-y-3">
            {data?.topContributors?.map((contributor: any, index: number) => (
              <div key={contributor.userId} className="flex items-center gap-3">
                <span className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-medium ${
                  index === 0 ? 'bg-yellow-400 text-yellow-900' :
                  index === 1 ? 'bg-gray-300 text-gray-700' :
                  index === 2 ? 'bg-orange-400 text-orange-900' :
                  'bg-gray-100 text-gray-600'
                }`}>
                  {index + 1}
                </span>
                <span className="flex-1 text-sm">{contributor.name}</span>
                <div className="flex items-center gap-2">
                  <div className="w-24 h-2 bg-gray-100 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-purple-500 rounded-full"
                      style={{ width: `${(contributor.editCount / (data?.topContributors?.[0]?.editCount || 1)) * 100}%` }}
                    />
                  </div>
                  <span className="text-sm text-gray-500 w-12 text-right">
                    {contributor.editCount}
                  </span>
                </div>
              </div>
            ))}
            {(!data?.topContributors || data.topContributors.length === 0) && (
              <div className="text-center py-8 text-gray-400 text-sm">
                暂无成员数据
              </div>
            )}
          </div>
        </div>

        <div className="bg-white rounded-xl p-6 border">
          <h3 className="font-medium mb-4 flex items-center gap-2">
            <Activity className="w-5 h-5 text-blue-500" />
            我的个人贡献
          </h3>
          <div className="grid grid-cols-2 gap-4">
            <div className="p-4 bg-blue-50 rounded-lg">
              <p className="text-xs text-blue-600">创建文档</p>
              <p className="text-2xl font-bold text-blue-700 mt-1">
                {personalData?.createdDocuments || 0}
              </p>
            </div>
            <div className="p-4 bg-green-50 rounded-lg">
              <p className="text-xs text-green-600">编辑次数</p>
              <p className="text-2xl font-bold text-green-700 mt-1">
                {personalData?.editCount || 0}
              </p>
            </div>
            <div className="p-4 bg-purple-50 rounded-lg">
              <p className="text-xs text-purple-600">收到评论</p>
              <p className="text-2xl font-bold text-purple-700 mt-1">
                {personalData?.commentsReceived || 0}
              </p>
            </div>
            <div className="p-4 bg-orange-50 rounded-lg">
              <p className="text-xs text-orange-600">连续编辑</p>
              <p className="text-2xl font-bold text-orange-700 mt-1">
                {personalData?.consecutiveEditDays || 0} 天
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
