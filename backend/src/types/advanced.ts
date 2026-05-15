export interface Annotation {
  id: string;
  session_id: string;
  user_id?: string;
  type: 'polygon' | 'path' | 'text' | 'measure';
  geometry: any;
  properties?: any;
  style?: any;
  created_at?: Date;
  updated_at?: Date;
}

export interface CollaborationSession {
  id: string;
  name: string;
  invite_code: string;
  creator_id?: string;
  status: 'active' | 'closed';
  camera_state?: any;
  filter_state?: any;
  created_at?: Date;
  updated_at?: Date;
}

export interface Bookmark {
  id: string;
  name: string;
  description?: string;
  camera_position: { x: number; y: number; z: number };
  camera_target: { x: number; y: number; z: number };
  zoom?: number;
  user_id?: string;
  is_public?: boolean;
  sort_order?: number;
  created_at?: Date;
}

export interface TrafficReport {
  id: string;
  report_date: Date;
  report_type: 'daily' | 'weekly';
  summary: {
    avg_speed: number;
    congestion_ratio: number;
    total_congestion_minutes: number;
    peak_hour: string;
    total_events: number;
  };
  congested_roads?: Array<{
    road_id: string;
    road_name: string;
    avg_speed: number;
    congestion_minutes: number;
    max_congestion_level: number;
  }>;
  district_ranking?: Array<{
    district_id: string;
    district_name: string;
    avg_congestion_index: number;
    total_roads: number;
    congested_roads: number;
    congestion_ratio: number;
  }>;
  generated_at?: Date;
}

export interface CongestedRoad {
  road_id: string;
  road_name: string;
  avg_speed: number;
  congestion_minutes: number;
  congestion_index: number;
  level: number;
  district_id?: string;
}

export interface RoadDetailSeries {
  time: string;
  congestion_level: number;
  avg_speed: number;
  vehicle_count: number;
}

export interface PredictionResult {
  road_id: string;
  predictions: Array<{
    timestamp: number;
    predicted_level: number;
    predicted_speed: number;
    confidence: number;
  }>;
}

export type WSMessageType =
  | 'annotation_create'
  | 'annotation_update'
  | 'annotation_delete'
  | 'annotation_sync'
  | 'camera_move'
  | 'session_join'
  | 'session_leave'
  | 'user_presence';

export interface WSAnnotationMessage {
  type: WSMessageType;
  data: Annotation | Annotation[] | string;
  user_id?: string;
  session_id: string;
  timestamp: number;
}

export interface WSCameraMessage {
  type: 'camera_move';
  session_id: string;
  user_id: string;
  data: {
    position: { x: number; y: number; z: number };
    target: { x: number; y: number; z: number };
    zoom: number;
  };
}
