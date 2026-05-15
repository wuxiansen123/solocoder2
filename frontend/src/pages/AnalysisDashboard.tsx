import React, { useState, useEffect } from 'react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, Legend, ResponsiveContainer, AreaChart, Area,
  PieChart, Pie, Cell
} from 'recharts';
import { RoadState } from '../types';

interface CongestedRoad {
  road_id: string;
  road_name: string;
  avg_speed: number;
  congestion_minutes: number;
  level: number;
  district_id?: string;
}

interface DistrictRanking {
  district_id: string;
  district_name: string;
  avg_congestion_index: number;
  total_roads: number;
  congested_roads: number;
  congestion_ratio: number;
}

interface RoadDetailData {
  time: string;
  congestion_level: number;
  avg_speed: number;
  vehicle_count: number;
}

const COLORS = ['#00cc66', '#ffcc00', '#ff6600', '#ff0000'];

const LEVEL_COLORS: Record<number, string> = {
  1: '#00cc66',
  2: '#ffcc00',
  3: '#ff6600',
  4: '#ff0000',
};

export default function AnalysisDashboard() {
  const [selectedDate, setSelectedDate] = useState(
    new Date().toISOString().split('T')[0]
  );
  const [congestedRoads, setCongestedRoads] = useState<CongestedRoad[]>([]);
  const [districtRanking, setDistrictRanking] = useState<DistrictRanking[]>([]);
  const [selectedRoad, setSelectedRoad] = useState<string | null>(null);
  const [roadDetail, setRoadDetail] = useState<RoadDetailData[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    loadDashboardData();
  }, [selectedDate]);

  useEffect(() => {
    if (selectedRoad) {
      loadRoadDetail(selectedRoad);
    }
  }, [selectedRoad, selectedDate]);

  const loadDashboardData = async () => {
    setLoading(true);
    try {
      const roadsRes = await fetch(`/api/advanced/analysis/congested-roads?date=${selectedDate}`);
      const roadsData = await roadsRes.json();
      if (roadsData.success) {
        setCongestedRoads(roadsData.data || []);
      }

      const districtRes = await fetch(`/api/advanced/analysis/district-ranking?date=${selectedDate}`);
      const districtData = await districtRes.json();
      if (districtData.success) {
        setDistrictRanking(districtData.data || []);
      }
    } catch (e) {
      console.error('加载数据失败', e);
      generateMockData();
    } finally {
      setLoading(false);
    }
  };

  const generateMockData = () => {
    const mockRoads: CongestedRoad[] = [];
    const roadNames = ['长安街', '建国路', '三环路', '四环路', '五环路', '二环路', '朝阳路', '平安大街'];
    for (let i = 0; i < 8; i++) {
      mockRoads.push({
        road_id: `road_${i + 1}`,
        road_name: roadNames[i],
        avg_speed: Math.round(20 + Math.random() * 40),
        congestion_minutes: Math.round(60 + Math.random() * 180),
        level: Math.floor(2 + Math.random() * 3),
        district_id: `district_${Math.floor(Math.random() * 6) + 1}`,
      });
    }
    mockRoads.sort((a, b) => b.congestion_minutes - a.congestion_minutes);
    setCongestedRoads(mockRoads);

    const districts = ['东城区', '西城区', '朝阳区', '海淀区', '丰台区', '石景山'];
    const mockDistricts: DistrictRanking[] = districts.map((name, i) => ({
      district_id: `district_${i + 1}`,
      district_name: name,
      avg_congestion_index: 1.5 + Math.random() * 2,
      total_roads: Math.round(20 + Math.random() * 30),
      congested_roads: Math.round(5 + Math.random() * 15),
      congestion_ratio: 0.2 + Math.random() * 0.4,
    }));
    mockDistricts.sort((a, b) => b.avg_congestion_index - a.avg_congestion_index);
    setDistrictRanking(mockDistricts);
  };

  const loadRoadDetail = async (roadId: string) => {
    try {
      const res = await fetch(`/api/advanced/analysis/road-detail/${roadId}?date=${selectedDate}`);
      const data = await res.json();
      if (data.success && data.data) {
        setRoadDetail(data.data);
      } else {
        generateMockRoadDetail();
      }
    } catch (e) {
      generateMockRoadDetail();
    }
  };

  const generateMockRoadDetail = () => {
    const mock: RoadDetailData[] = [];
    for (let i = 0; i < 24; i++) {
      let level = 1;
      if ((i >= 7 && i <= 9) || (i >= 17 && i <= 19)) {
        level = 3 + Math.random();
      } else if (i >= 6 && i <= 10) {
        level = 2 + Math.random();
      } else if (i >= 16 && i <= 21) {
        level = 2 + Math.random();
      }
      mock.push({
        time: `${String(i).padStart(2, '0')}:00`,
        congestion_level: Math.min(4, Math.max(1, Math.round(level))),
        avg_speed: Math.round(60 - level * 12),
        vehicle_count: Math.round(50 + Math.random() * 100),
      });
    }
    setRoadDetail(mock);
  };

  const pieData = [
    { name: '畅通', value: congestedRoads.filter(r => r.level === 1).length },
    { name: '缓行', value: congestedRoads.filter(r => r.level === 2).length },
    { name: '拥堵', value: congestedRoads.filter(r => r.level === 3).length },
    { name: '严重拥堵', value: congestedRoads.filter(r => r.level === 4).length },
  ];

  if (loading) {
    return (
      <div style={{
        minHeight: '100vh',
        background: '#0a1428',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: '#fff',
      }}>
        加载中...
      </div>
    );
  }

  return (
    <div style={{
      minHeight: '100vh',
      background: 'linear-gradient(135deg, #0a1428 0%, #1a2744 100%)',
      padding: 24,
      color: '#fff',
    }}>
      <div style={{
        maxWidth: 1400,
        margin: '0 auto',
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 24,
        }}>
          <div>
            <h1 style={{
              margin: 0,
              fontSize: 28,
              fontWeight: 700,
              background: 'linear-gradient(90deg, #60a5fa, #a78bfa)',
              WebkitBackgroundClip: 'text',
              WebkitTextFillColor: 'transparent',
            }}>
              📊 交通拥堵分析仪表盘
            </h1>
            <p style={{ color: '#94a3b8', marginTop: 8 }}>
              实时监测城市道路交通运行状态
            </p>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => setSelectedDate(e.target.value)}
            style={{
              padding: '10px 16px',
              borderRadius: 8,
              border: '1px solid #334155',
              background: '#1e293b',
              color: '#fff',
              fontSize: 14,
            }}
          />
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 16,
          marginBottom: 24,
        }}>
          {[
            { label: '监测道路总数', value: 150, color: '#60a5fa' },
            { label: '拥堵路段数', value: congestedRoads.length, color: '#f87171' },
            { label: '平均车速', value: '38.5 km/h', color: '#34d399' },
            { label: '拥堵率', value: `${Math.round(congestedRoads.length / 150 * 100)}%`, color: '#fbbf24' },
          ].map((stat, i) => (
            <div key={i} style={{
              background: 'rgba(30, 41, 59, 0.8)',
              borderRadius: 16,
              padding: 20,
              border: '1px solid rgba(59, 130, 246, 0.2)',
            }}>
              <div style={{ color: '#94a3b8', fontSize: 13, marginBottom: 8 }}>
                {stat.label}
              </div>
              <div style={{
                fontSize: 32,
                fontWeight: 700,
                color: stat.color,
              }}>
                {stat.value}
              </div>
            </div>
          ))}
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: 24,
          marginBottom: 24,
        }}>
          <div style={{
            background: 'rgba(30, 41, 59, 0.8)',
            borderRadius: 16,
            padding: 20,
            border: '1px solid rgba(59, 130, 246, 0.2)',
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 16, color: '#e2e8f0' }}>
              🏆 拥堵路段排行 TOP 8
            </h3>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={congestedRoads} layout="vertical" margin={{ left: 80 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis type="number" stroke="#64748b" />
                <YAxis dataKey="road_name" type="category" stroke="#64748b" width={70} tick={{ fontSize: 11 }} />
                <Tooltip
                  contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 8 }}
                  labelStyle={{ color: '#e2e8f0' }}
                />
                <Bar dataKey="congestion_minutes" name="拥堵时长(分钟)" radius={[0, 4, 4, 0]}>
                  {congestedRoads.map((entry, index) => (
                    <Cell key={index} fill={LEVEL_COLORS[entry.level] || '#60a5fa'} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div style={{
            background: 'rgba(30, 41, 59, 0.8)',
            borderRadius: 16,
            padding: 20,
            border: '1px solid rgba(59, 130, 246, 0.2)',
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 16, color: '#e2e8f0' }}>
              📍 行政区拥堵指数排名
            </h3>
            <ResponsiveContainer width="100%" height={320}>
              <BarChart data={districtRanking} margin={{ left: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                <XAxis dataKey="district_name" stroke="#64748b" tick={{ fontSize: 10 }} />
                <YAxis stroke="#64748b" />
                <Tooltip
                  contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 8 }}
                  labelStyle={{ color: '#e2e8f0' }}
                />
                <Bar dataKey="avg_congestion_index" name="平均拥堵指数" fill="#f59e0b" radius={[4, 4, 0, 0]} />
                <Bar dataKey="congestion_ratio" name="拥堵路段占比" fill="#ef4444" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: '1fr 2fr',
          gap: 24,
        }}>
          <div style={{
            background: 'rgba(30, 41, 59, 0.8)',
            borderRadius: 16,
            padding: 20,
            border: '1px solid rgba(59, 130, 246, 0.2)',
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 16, color: '#e2e8f0' }}>
              🎯 拥堵状态分布
            </h3>
            <ResponsiveContainer width="100%" height={200}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  dataKey="value"
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                  labelLine={false}
                >
                  {pieData.map((_, index) => (
                    <Cell key={index} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div style={{
            background: 'rgba(30, 41, 59, 0.8)',
            borderRadius: 16,
            padding: 20,
            border: '1px solid rgba(59, 130, 246, 0.2)',
          }}>
            <h3 style={{ margin: '0 0 16px 0', fontSize: 16, color: '#e2e8f0' }}>
              📈 {selectedRoad ? `${congestedRoads.find(r => r.road_id === selectedRoad)?.road_name || '路段'}拥堵趋势` : '选择路段查看24小时拥堵趋势'}
            </h3>
            <div style={{ display: 'flex', gap: 8, marginBottom: 16, flexWrap: 'wrap' }}>
              {congestedRoads.map((road) => (
                <button
                  key={road.road_id}
                  onClick={() => setSelectedRoad(road.road_id)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: 6,
                    border: selectedRoad === road.road_id ? '1px solid #3b82f6' : '1px solid #334155',
                    background: selectedRoad === road.road_id ? 'rgba(59, 130, 246, 0.2)' : 'transparent',
                    color: selectedRoad === road.road_id ? '#60a5fa' : '#94a3b8',
                    cursor: 'pointer',
                    fontSize: 12,
                  }}
                >
                  {road.road_name}
                </button>
              ))}
            </div>
            {roadDetail.length > 0 && (
              <ResponsiveContainer width="100%" height={200}>
                <AreaChart data={roadDetail}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
                  <XAxis dataKey="time" stroke="#64748b" tick={{ fontSize: 10 }} />
                  <YAxis stroke="#64748b" domain={[0, 4]} />
                  <Tooltip
                    contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 8 }}
                    labelStyle={{ color: '#e2e8f0' }}
                  />
                  <defs>
                    <linearGradient id="colorLevel" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.8} />
                      <stop offset="95%" stopColor="#f59e0b" stopOpacity={0.1} />
                    </linearGradient>
                  </defs>
                  <Area
                    type="monotone"
                    dataKey="congestion_level"
                    stroke="#f59e0b"
                    strokeWidth={2}
                    fill="url(#colorLevel)"
                    name="拥堵等级"
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
