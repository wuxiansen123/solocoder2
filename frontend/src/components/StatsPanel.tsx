import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell } from 'recharts';
import { TrafficSnapshot, District } from '../types';

interface StatsPanelProps {
  snapshot: TrafficSnapshot | null;
  speedHistory: { time: string; speed: number }[];
  districts: District[];
  selectedDistrict: string;
  onDistrictChange: (districtId: string) => void;
  selectedRoadLevels: number[];
  onRoadLevelChange: (levels: number[]) => void;
}

const COLORS = ['#00cc66', '#ffcc00', '#ff6600', '#ff0000'];

const ROAD_LEVELS = [
  { id: 1, name: '快速路' },
  { id: 2, name: '主干路' },
  { id: 3, name: '次干路' },
  { id: 4, name: '支路' },
];

export default function StatsPanel({
  snapshot,
  speedHistory,
  districts,
  selectedDistrict,
  onDistrictChange,
  selectedRoadLevels,
  onRoadLevelChange,
}: StatsPanelProps) {
  const pieData = [
    { name: '畅通', value: 50 },
    { name: '缓行', value: 30 },
    { name: '拥堵', value: 15 },
    { name: '严重拥堵', value: 5 },
  ];

  return (
    <div style={{
      position: 'absolute',
      top: 20,
      left: 20,
      width: 320,
      background: 'rgba(10, 20, 40, 0.9)',
      borderRadius: 12,
      padding: 20,
      color: 'white',
      boxShadow: '0 4px 20px rgba(0, 0, 0, 0.5)',
    }}>
      <h2 style={{ margin: '0 0 20px 0', fontSize: 20, borderBottom: '1px solid #334155', paddingBottom: 10 }}>
        🚦 交通运行概览
      </h2>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 20 }}>
        <div style={{ background: 'rgba(59, 130, 246, 0.2)', padding: 12, borderRadius: 8, textAlign: 'center' }}>
          <div style={{ fontSize: 24, fontWeight: 'bold', color: '#60a5fa' }}>
            {snapshot?.avg_speed_total.toFixed(1) || '--'}
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>平均车速 (km/h)</div>
        </div>
        <div style={{ background: 'rgba(239, 68, 68, 0.2)', padding: 12, borderRadius: 8, textAlign: 'center' }}>
          <div style={{ fontSize: 24, fontWeight: 'bold', color: '#f87171' }}>
            {((snapshot?.congestion_ratio || 0) * 100).toFixed(1)}%
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>拥堵路段占比</div>
        </div>
        <div style={{ background: 'rgba(34, 197, 94, 0.2)', padding: 12, borderRadius: 8, textAlign: 'center' }}>
          <div style={{ fontSize: 24, fontWeight: 'bold', color: '#4ade80' }}>
            {snapshot?.vehicle_count || '--'}
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>在线车辆数</div>
        </div>
        <div style={{ background: 'rgba(251, 146, 60, 0.2)', padding: 12, borderRadius: 8, textAlign: 'center' }}>
          <div style={{ fontSize: 24, fontWeight: 'bold', color: '#fb923c' }}>
            {snapshot?.congestion_count || '--'}
          </div>
          <div style={{ fontSize: 12, color: '#94a3b8' }}>拥堵路段数</div>
        </div>
      </div>

      <div style={{ marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: 14, color: '#94a3b8' }}>近1小时平均车速</h3>
        <ResponsiveContainer width="100%" height={120}>
          <LineChart data={speedHistory}>
            <CartesianGrid strokeDasharray="3 3" stroke="#334155" />
            <XAxis dataKey="time" stroke="#64748b" fontSize={10} />
            <YAxis stroke="#64748b" fontSize={10} domain={[20, 60]} />
            <Tooltip
              contentStyle={{ background: '#1e293b', border: 'none', borderRadius: 8 }}
              labelStyle={{ color: '#94a3b8' }}
            />
            <Line type="monotone" dataKey="speed" stroke="#3b82f6" strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div style={{ marginBottom: 20 }}>
        <h3 style={{ margin: '0 0 10px 0', fontSize: 14, color: '#94a3b8' }}>路况分布</h3>
        <ResponsiveContainer width="100%" height={100}>
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              innerRadius={25}
              outerRadius={40}
              dataKey="value"
            >
              {pieData.map((_, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div style={{ display: 'flex', justifyContent: 'center', gap: 15, marginTop: 5 }}>
          {pieData.map((item, index) => (
            <div key={item.name} style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 10 }}>
              <div style={{ width: 8, height: 8, borderRadius: '50%', background: COLORS[index] }} />
              <span style={{ color: '#94a3b8' }}>{item.name}</span>
            </div>
          ))}
        </div>
      </div>

      <div>
        <h3 style={{ margin: '0 0 10px 0', fontSize: 14, color: '#94a3b8' }}>数据筛选</h3>
        <div style={{ marginBottom: 10 }}>
          <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 5 }}>行政区划</label>
          <select
            value={selectedDistrict}
            onChange={(e) => onDistrictChange(e.target.value)}
            style={{
              width: '100%',
              padding: 8,
              borderRadius: 6,
              background: '#1e293b',
              border: '1px solid #334155',
              color: 'white',
              fontSize: 12,
            }}
          >
            <option value="">全部区域</option>
            {districts.map((d) => (
              <option key={d.id} value={d.id}>{d.name}</option>
            ))}
          </select>
        </div>
        <div>
          <label style={{ fontSize: 12, color: '#94a3b8', display: 'block', marginBottom: 5 }}>道路等级</label>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            {ROAD_LEVELS.map((level) => (
              <label key={level.id} style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                <input
                  type="checkbox"
                  checked={selectedRoadLevels.includes(level.id)}
                  onChange={(e) => {
                    if (e.target.checked) {
                      onRoadLevelChange([...selectedRoadLevels, level.id]);
                    } else {
                      onRoadLevelChange(selectedRoadLevels.filter((l) => l !== level.id));
                    }
                  }}
                  style={{ accentColor: '#3b82f6' }}
                />
                <span style={{ fontSize: 12, color: '#e2e8f0' }}>{level.name}</span>
              </label>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
