export interface GPSData {
  vehicle_id: string;
  lng: number;
  lat: number;
  speed: number;
  direction: number;
  timestamp: number;
}

export interface Road {
  id: string;
  name: string;
  level: number;
  geometry: {
    type: string;
    coordinates: number[][];
  };
  length: number;
  lanes: number;
  speed_limit: number;
  district_id?: string;
}

export interface RoadState {
  road_id: string;
  speed: number;
  congestion_level: number;
  avg_speed: number;
  vehicle_count?: number;
}

export interface TrafficSnapshot {
  timestamp: number;
  road_states: RoadState[];
  avg_speed_total: number;
  congestion_ratio: number;
  vehicle_count: number;
  congestion_count: number;
  total_roads: number;
}

export interface TrafficEvent {
  id: string;
  type: 'accident' | 'construction' | 'control';
  lng: number;
  lat: number;
  description: string;
  radius: number;
  status: 'active' | 'resolved';
  reported_at: Date;
  estimated_recovery?: Date;
  created_at?: Date;
}

export interface VehiclePosition {
  vehicle_id: string;
  lng: number;
  lat: number;
  speed: number;
  direction: number;
}

export interface WSMessage {
  type: 'traffic_snapshot' | 'vehicle_positions' | 'subscribe' | 'ping' | 'pong';
  data?: any;
  filter?: {
    district?: string;
    road_level?: string;
  };
}
