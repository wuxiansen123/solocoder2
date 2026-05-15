import { useState, useEffect, useRef } from 'react';
import TrafficScene from './components/TrafficScene';
import StatsPanel from './components/StatsPanel';
import ReplayControls from './components/ReplayControls';
import CollaborationPanel from './components/CollaborationPanel';
import DashboardMode from './components/DashboardMode';
import ExportPanel from './components/ExportPanel';
import AnalysisDashboard from './pages/AnalysisDashboard';
import { TrafficWebSocket } from './services/websocket';
import { Road, TrafficSnapshot, VehiclePosition, RoadState, District, TrafficEvent } from './types';

const MOCK_DISTRICTS: District[] = [
  { id: 'district_1', name: '东城区' },
  { id: 'district_2', name: '西城区' },
  { id: 'district_3', name: '朝阳区' },
  { id: 'district_4', name: '海淀区' },
  { id: 'district_5', name: '丰台区' },
  { id: 'district_6', name: '石景山' },
];

const MOCK_BOOKMARKS = [
  { id: '1', name: '全市俯瞰', camera_position: { x: 0, y: 500, z: 500 }, camera_target: { x: 0, y: 0, z: 0 } },
  { id: '2', name: '中心区域', camera_position: { x: 0, y: 200, z: 200 }, camera_target: { x: 0, y: 0, z: 0 } },
  { id: '3', name: '东区特写', camera_position: { x: 300, y: 100, z: 0 }, camera_target: { x: 300, y: 0, z: 0 } },
];

function generateMockRoads(count: number): Road[] {
  const roads: Road[] = [];
  for (let i = 0; i < count; i++) {
    const level = Math.ceil(Math.random() * 4);
    const isHorizontal = Math.random() > 0.5;
    const startLng = 116.2 + Math.random() * 0.4;
    const startLat = 39.8 + Math.random() * 0.35;
    const length = 0.02 + Math.random() * 0.03;

    const coordinates: number[][] = [];
    const steps = 8;
    for (let s = 0; s <= steps; s++) {
      if (isHorizontal) {
        coordinates.push([
          startLng + (length * s / steps) * (1 + (Math.random() - 0.5) * 0.2),
          startLat + (Math.random() - 0.5) * 0.01,
        ]);
      } else {
        coordinates.push([
          startLng + (Math.random() - 0.5) * 0.01,
          startLat + (length * s / steps) * (1 + (Math.random() - 0.5) * 0.2),
        ]);
      }
    }

    roads.push({
      id: `road_${i + 1}`,
      name: `${['长安街', '建国路', '三环路', '四环路', '五环路', '二环路', '朝阳路', '平安大街'][i % 8]}${i + 1}号`,
      level,
      geometry: { type: 'LineString', coordinates },
      length: Math.random() * 5000,
      lanes: 2 + Math.floor(Math.random() * 4),
      speed_limit: [80, 60, 40, 30][level - 1],
      district_id: MOCK_DISTRICTS[Math.floor(Math.random() * MOCK_DISTRICTS.length)].id,
    });
  }
  return roads;
}

function MainApp() {
  const [roads] = useState<Road[]>(() => generateMockRoads(150));
  const [roadStates, setRoadStates] = useState<Map<string, RoadState>>(new Map());
  const [vehicles, setVehicles] = useState<VehiclePosition[]>([]);
  const [events] = useState<TrafficEvent[]>([]);
  const [snapshot, setSnapshot] = useState<TrafficSnapshot | null>(null);
  const [speedHistory, setSpeedHistory] = useState<{ time: string; speed: number }[]>([]);
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedRoadLevels, setSelectedRoadLevels] = useState<number[]>([1, 2, 3, 4]);
  const wsRef = useRef<TrafficWebSocket | null>(null);

  const [isReplayMode, setIsReplayMode] = useState(false);
  const [replaySpeed, setReplaySpeed] = useState(1);
  const [replayCurrentTime, setReplayCurrentTime] = useState(Date.now());
  const [replayStartTime, setReplayStartTime] = useState(Date.now() - 3600000);
  const [replayEndTime, setReplayEndTime] = useState(Date.now());

  const [isDashboardMode, setIsDashboardMode] = useState(false);

  const [currentSession, setCurrentSession] = useState<any>(null);
  const [annotations, setAnnotations] = useState<any[]>([]);
  const [userPresence, setUserPresence] = useState<any[]>([]);
  const [isFollowing, setIsFollowing] = useState(false);

  useEffect(() => {
    const ws = new TrafficWebSocket();
    wsRef.current = ws;

    ws.onSnapshot((data) => {
      setSnapshot(data);
      const newStates = new Map<string, RoadState>();
      data.road_states.forEach((state) => {
        newStates.set(state.road_id, state);
      });
      setRoadStates(newStates);

      const now = new Date();
      const timeStr = `${now.getHours().toString().padStart(2, '0')}:${now.getMinutes().toString().padStart(2, '0')}`;
      setSpeedHistory((prev) => {
        const updated = [...prev, { time: timeStr, speed: data.avg_speed_total }];
        if (updated.length > 20) updated.shift();
        return updated;
      });
    });

    ws.onVehiclePositions((positions) => {
      setVehicles(positions);
    });

    ws.connect();

    return () => {
      ws.disconnect();
    };
  }, []);

  const filteredRoads = roads.filter((road) => {
    const districtMatch = !selectedDistrict || road.district_id === selectedDistrict;
    const levelMatch = selectedRoadLevels.includes(road.level);
    return districtMatch && levelMatch;
  });

  const handleCreateSession = (name: string) => {
    setCurrentSession({
      id: 'session_' + Date.now(),
      name,
      invite_code: Math.random().toString(36).substring(2, 8).toUpperCase(),
      created_by: 'user_1',
    });
    setUserPresence([{ id: 'user_1', name: '我' }]);
  };

  const handleJoinSession = (inviteCode: string) => {
    setCurrentSession({
      id: 'session_' + Date.now(),
      name: '协同会话',
      invite_code: inviteCode,
      created_by: 'host',
    });
    setUserPresence([{ id: 'host', name: '主持人' }, { id: 'user_1', name: '我' }]);
  };

  const handleLeaveSession = () => {
    setCurrentSession(null);
    setAnnotations([]);
    setUserPresence([]);
    setIsFollowing(false);
  };

  const handleCaptureScreenshot = async (): Promise<string> => {
    const canvas = document.querySelector('canvas');
    if (canvas) {
      return canvas.toDataURL('image/png', 1.0);
    }
    return '';
  };

  return (
    <div style={{ width: '100vw', height: '100vh', overflow: 'hidden', position: 'relative' }}>
      <TrafficScene
        roads={filteredRoads}
        roadStates={roadStates}
        vehicles={vehicles.slice(0, 500)}
        events={events}
      />

      {!isDashboardMode && (
        <StatsPanel
          snapshot={snapshot}
          speedHistory={speedHistory}
          districts={MOCK_DISTRICTS}
          selectedDistrict={selectedDistrict}
          onDistrictChange={setSelectedDistrict}
          selectedRoadLevels={selectedRoadLevels}
          onRoadLevelChange={setSelectedRoadLevels}
        />
      )}

      {!isDashboardMode && (
        <div style={{
          position: 'absolute',
          top: 20,
          left: '50%',
          transform: 'translateX(-50%)',
          background: 'rgba(10, 20, 40, 0.9)',
          padding: '12px 24px',
          borderRadius: 8,
          color: 'white',
          fontSize: 18,
          fontWeight: 'bold',
          zIndex: 1000,
        }}>
          🏙️ 智慧城市交通可视化平台
        </div>
      )}

      {!isDashboardMode && (
        <div style={{
          position: 'absolute',
          bottom: 20,
          right: 20,
          background: 'rgba(10, 20, 40, 0.9)',
          padding: 12,
          borderRadius: 8,
          color: 'white',
          fontSize: 12,
          zIndex: 1000,
        }}>
          <div style={{ fontWeight: 'bold', marginBottom: 8 }}>图例</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 12, height: 4, background: '#00cc66' }} />
              <span>畅通</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 12, height: 4, background: '#ffcc00' }} />
              <span>缓行</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 12, height: 4, background: '#ff6600' }} />
              <span>拥堵</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <div style={{ width: 12, height: 4, background: '#ff0000' }} />
              <span>严重拥堵</span>
            </div>
          </div>
        </div>
      )}

      <button
        onClick={() => window.location.href = '/analysis'}
        style={{
          position: 'absolute',
          top: 80,
          left: 20,
          padding: '12px 20px',
          borderRadius: 12,
          border: 'none',
          background: 'linear-gradient(135deg, #6366f1, #4f46e5)',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 500,
          boxShadow: '0 4px 16px rgba(99, 102, 241, 0.4)',
          zIndex: 1000,
        }}
      >
        📊 分析仪表盘
      </button>

      <button
        onClick={() => setIsReplayMode(!isReplayMode)}
        style={{
          position: 'absolute',
          top: 140,
          left: 20,
          padding: '12px 20px',
          borderRadius: 12,
          border: 'none',
          background: isReplayMode
            ? 'linear-gradient(135deg, #10b981, #059669)'
            : 'linear-gradient(135deg, #ec4899, #db2777)',
          color: '#fff',
          cursor: 'pointer',
          fontSize: 14,
          fontWeight: 500,
          boxShadow: '0 4px 16px rgba(236, 72, 153, 0.4)',
          zIndex: 1000,
        }}
      >
        {isReplayMode ? '⏸ 退出回放' : '🎬 历史回放'}
      </button>

      {isReplayMode && (
        <ReplayControls
          isPlaying={false}
          currentTime={replayCurrentTime}
          startTime={replayStartTime}
          endTime={replayEndTime}
          speed={replaySpeed}
          onPlay={() => {}}
          onPause={() => {}}
          onTimeChange={setReplayCurrentTime}
          onSpeedChange={setReplaySpeed}
          onRangeChange={() => {}}
        />
      )}

      <CollaborationPanel
        currentSession={currentSession}
        annotations={annotations}
        userPresence={userPresence}
        isFollowing={isFollowing}
        onCreateSession={handleCreateSession}
        onJoinSession={handleJoinSession}
        onLeaveSession={handleLeaveSession}
        onCreateAnnotation={() => {}}
        onDeleteAnnotation={() => {}}
        onToggleFollow={() => setIsFollowing(!isFollowing)}
      />

      <DashboardMode
        isDashboardMode={isDashboardMode}
        onToggleDashboard={() => setIsDashboardMode(!isDashboardMode)}
        bookmarks={MOCK_BOOKMARKS}
        onGoToBookmark={() => {}}
        snapshotData={snapshot ? {
          avg_speed: snapshot.avg_speed_total,
          congestion_ratio: snapshot.congestion_ratio,
          vehicle_count: snapshot.vehicle_count,
          event_count: events.length,
        } : undefined}
      />

      <ExportPanel
        roads={roads}
        snapshotData={snapshot ? {
          avg_speed: snapshot.avg_speed_total,
          congestion_ratio: snapshot.congestion_ratio,
          vehicle_count: snapshot.vehicle_count,
        } : undefined}
        onCaptureScreenshot={handleCaptureScreenshot}
      />
    </div>
  );
}

function App() {
  const [currentPage, setCurrentPage] = useState<'map' | 'analysis'>('map');

  useEffect(() => {
    if (window.location.pathname === '/analysis') {
      setCurrentPage('analysis');
    }
  }, []);

  if (currentPage === 'analysis') {
    return <AnalysisDashboard />;
  }

  return <MainApp />;
}

export default App;
