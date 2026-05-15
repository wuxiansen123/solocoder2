CREATE EXTENSION IF NOT EXISTS postgis;

CREATE TABLE IF NOT EXISTS roads (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  level INTEGER NOT NULL,
  geometry JSONB NOT NULL,
  length DOUBLE PRECISION NOT NULL,
  lanes INTEGER NOT NULL DEFAULT 2,
  speed_limit INTEGER NOT NULL DEFAULT 60,
  district_id VARCHAR(64),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS traffic_events (
  id VARCHAR(64) PRIMARY KEY,
  type VARCHAR(32) NOT NULL,
  lng DOUBLE PRECISION NOT NULL,
  lat DOUBLE PRECISION NOT NULL,
  description TEXT,
  radius DOUBLE PRECISION NOT NULL DEFAULT 500,
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  reported_at TIMESTAMP NOT NULL,
  estimated_recovery TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS traffic_snapshots (
  id VARCHAR(64) PRIMARY KEY,
  timestamp BIGINT NOT NULL,
  road_states JSONB NOT NULL,
  avg_speed_total DOUBLE PRECISION NOT NULL,
  congestion_count INTEGER NOT NULL,
  total_roads INTEGER NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS collaboration_sessions (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  invite_code VARCHAR(6) UNIQUE NOT NULL,
  creator_id VARCHAR(64),
  status VARCHAR(32) NOT NULL DEFAULT 'active',
  camera_state JSONB,
  filter_state JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS annotations (
  id VARCHAR(64) PRIMARY KEY,
  session_id VARCHAR(64) REFERENCES collaboration_sessions(id) ON DELETE CASCADE,
  user_id VARCHAR(64),
  type VARCHAR(32) NOT NULL,
  geometry JSONB NOT NULL,
  properties JSONB,
  style JSONB,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS bookmarks (
  id VARCHAR(64) PRIMARY KEY,
  name VARCHAR(255) NOT NULL,
  description TEXT,
  camera_position JSONB NOT NULL,
  camera_target JSONB NOT NULL,
  zoom DOUBLE PRECISION,
  user_id VARCHAR(64),
  is_public BOOLEAN DEFAULT FALSE,
  sort_order INTEGER DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS traffic_reports (
  id VARCHAR(64) PRIMARY KEY,
  report_date DATE UNIQUE NOT NULL,
  report_type VARCHAR(32) NOT NULL DEFAULT 'daily',
  summary JSONB NOT NULL,
  congested_roads JSONB,
  district_ranking JSONB,
  generated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS idx_roads_district ON roads(district_id);
CREATE INDEX IF NOT EXISTS idx_roads_level ON roads(level);
CREATE INDEX IF NOT EXISTS idx_traffic_events_status ON traffic_events(status);
CREATE INDEX IF NOT EXISTS idx_traffic_snapshots_timestamp ON traffic_snapshots(timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_traffic_snapshots_road_states_gin ON traffic_snapshots USING GIN (road_states);
CREATE INDEX IF NOT EXISTS idx_traffic_snapshots_created_at ON traffic_snapshots(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_annotations_session ON annotations(session_id);
CREATE INDEX IF NOT EXISTS idx_collaboration_invite ON collaboration_sessions(invite_code);
CREATE INDEX IF NOT EXISTS idx_bookmarks_user ON bookmarks(user_id);
CREATE INDEX IF NOT EXISTS idx_reports_date ON traffic_reports(report_date);
