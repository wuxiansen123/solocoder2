import React, { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Radar,
  BarChart,
  Bar,
  Legend,
} from 'recharts';
import { analyticsAPI } from '../services/api';

const AnalyticsDashboard: React.FC = () => {
  const [growthData, setGrowthData] = useState<any[]>([]);
  const [weaknesses, setWeaknesses] = useState<any[]>([]);
  const [positionMatch, setPositionMatch] = useState<any>(null);
  const [selectedPosition, setSelectedPosition] = useState('backend');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadAnalyticsData();
  }, [selectedPosition]);

  const loadAnalyticsData = async () => {
    setLoading(true);
    try {
      const [growthRes, weaknessesRes, matchRes] = await Promise.all([
        analyticsAPI.getGrowth(),
        analyticsAPI.getWeaknesses(),
        analyticsAPI.getPositionMatch(selectedPosition),
      ]);

      setGrowthData(growthRes.data.data.growth_history || []);
      setWeaknesses(weaknessesRes.data.data.weaknesses || []);
      setPositionMatch(matchRes.data.data);
    } catch (error) {
      console.error('Failed to load analytics:', error);
    } finally {
      setLoading(false);
    }
  };

  const positions = [
    { id: 'frontend', name: '前端开发' },
    { id: 'backend', name: '后端开发' },
    { id: 'data', name: '数据科学' },
    { id: 'ai', name: 'AI/机器学习' },
    { id: 'product', name: '产品经理' },
  ];

  const dimensionNames: Record<string, string> = {
    completeness: '内容完整',
    clarity: '逻辑清晰',
    depth: '专业深度',
    fluency: '表达流畅',
    confidence: '自信心',
  };

  return (
    <div className="p-6">
      <h1 className="text-2xl font-bold text-gray-900 mb-6">📊 数据分析中心</h1>

      {loading ? (
        <div className="flex items-center justify-center min-h-[400px]">
          <div className="text-gray-500">加载中...</div>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">📈 能力成长趋势</h2>
            {growthData.length > 0 ? (
              <div className="h-80">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={growthData.slice(-20)}>
                    <CartesianGrid strokeDasharray="3 3" />
                    <XAxis dataKey="date" tickFormatter={(value) => value?.split('T')[0]} />
                    <YAxis domain={[0, 10]} />
                    <Tooltip />
                    <Legend />
                    <Line type="monotone" dataKey="completeness" name="内容完整" stroke="#3b82f6" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="clarity" name="逻辑清晰" stroke="#10b981" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="depth" name="专业深度" stroke="#f59e0b" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="fluency" name="表达流畅" stroke="#ef4444" strokeWidth={2} dot={false} />
                    <Line type="monotone" dataKey="confidence" name="自信心" stroke="#8b5cf6" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <div className="h-80 flex items-center justify-center text-gray-500">
                完成更多面试后查看成长趋势
              </div>
            )}
          </div>

          <div className="grid grid-cols-2 gap-6">
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">🎯 岗位匹配度分析</h2>
              <div className="mb-4">
                <select
                  value={selectedPosition}
                  onChange={(e) => setSelectedPosition(e.target.value)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-blue-500 focus:border-blue-500"
                >
                  {positions.map((pos) => (
                    <option key={pos.id} value={pos.id}>
                      {pos.name}
                    </option>
                  ))}
                </select>
              </div>

              {positionMatch && (
                <div className="space-y-4">
                  <div className="text-center">
                    <div className="text-4xl font-bold text-blue-600">{positionMatch.overall_match}%</div>
                    <div className="text-sm text-gray-500 mt-1">总体匹配度</div>
                  </div>
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <RadarChart data={positionMatch.radar_data || []}>
                        <PolarGrid />
                        <PolarAngleAxis dataKey="dimension" />
                        <PolarRadiusAxis angle={30} domain={[0, 10]} />
                        <Radar name="您的能力" dataKey="user_score" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.5} />
                        <Radar name="岗位要求" dataKey="required_score" stroke="#ef4444" fill="#ef4444" fillOpacity={0.2} />
                      </RadarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
              <h2 className="text-lg font-semibold text-gray-900 mb-4">⚠️ 待提升能力</h2>
              {weaknesses.length > 0 ? (
                <div className="space-y-4">
                  {weaknesses.slice(0, 3).map((weakness, index) => (
                    <div key={index} className="p-4 bg-orange-50 rounded-lg border border-orange-100">
                      <div className="flex items-center justify-between mb-2">
                        <span className="font-medium text-gray-900">{dimensionNames[weakness.dimension] || weakness.dimension}</span>
                        <span className="text-2xl font-bold text-orange-600">{weakness.score?.toFixed(1) || 'N/A'}</span>
                      </div>
                      <p className="text-sm text-gray-600">{weakness.recommendation || '建议多加练习，提升该维度的表现'}</p>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="h-64 flex items-center justify-center text-gray-500">
                  <div className="text-center">
                    <div className="text-4xl mb-2">🎉</div>
                    <p>表现优秀，暂无明显短板</p>
                  </div>
                </div>
              )}
            </div>
          </div>

          <div className="bg-white rounded-xl shadow-sm border border-gray-100 p-6">
            <h2 className="text-lg font-semibold text-gray-900 mb-4">📝 能力提升建议</h2>
            <div className="grid grid-cols-3 gap-4">
              <div className="p-4 bg-blue-50 rounded-lg">
                <h3 className="font-medium text-blue-900 mb-2">技术能力</h3>
                <ul className="space-y-2 text-sm text-blue-800">
                  <li>• 深入学习数据结构与算法</li>
                  <li>• 掌握系统设计基本原则</li>
                  <li>• 关注行业最新技术动态</li>
                  <li>• 多做编程项目实战</li>
                </ul>
              </div>
              <div className="p-4 bg-green-50 rounded-lg">
                <h3 className="font-medium text-green-900 mb-2">沟通表达</h3>
                <ul className="space-y-2 text-sm text-green-800">
                  <li>• 练习STAR原则回答问题</li>
                  <li>• 先梳理要点再逐条展开</li>
                  <li>• 多用具体案例和数据支撑</li>
                  <li>• 录音回放检查表达流畅度</li>
                </ul>
              </div>
              <div className="p-4 bg-purple-50 rounded-lg">
                <h3 className="font-medium text-purple-900 mb-2">心理建设</h3>
                <ul className="space-y-2 text-sm text-purple-800">
                  <li>• 多做模拟面试缓解紧张</li>
                  <li>• 保持积极心态和自信心</li>
                  <li>• 深呼吸调整语速和节奏</li>
                  <li>• 正视问题，诚实作答</li>
                </ul>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default AnalyticsDashboard;
