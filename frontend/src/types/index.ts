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

export interface VehiclePosition {
  vehicle_id: string;
  lng: number;
  lat: number;
  speed: number;
  direction: number;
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

export interface District {
  id: string;
  name: string;
}

export type CongestionLevel = 0 | 1 | 2 | 3 | 4;

export const CONGESTION_COLORS: Record<CongestionLevel, string> = {
  0: '#808080',
  1: '#00cc66',
  2: '#ffcc00',
  3: '#ff6600',
  4: '#ff0000',
};

export const EVENT_COLORS: Record<string, string> = {
  accident: '#ff0000',
  construction: '#ff6600',
  control: '#0066ff',
};

export const ROAD_WIDTHS: Record<number, number> = {
  1: 12,
  2: 8,
  3: 5,
  4: 3,
};
