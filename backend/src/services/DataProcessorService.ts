import { config } from '../config';
import pool from '../config/database';
import { GPSData, RoadState, Road, TrafficSnapshot } from '../types';
import * as turf from '@turf/turf';
import { v4 as uuidv4 } from 'uuid';

export class DataProcessorService {
  private roads: Road[] = [];
  private roadSpeeds: Map<string, number[]> = new Map();
  private onSnapshotCallback?: (snapshot: TrafficSnapshot) => void;
  private snapshotInterval?: NodeJS.Timeout;
  private vehiclePositions: Map<string, GPSData> = new Map();

  constructor(roads: Road[]) {
    this.roads = roads;
    roads.forEach(road => {
      this.roadSpeeds.set(road.id, []);
    });
  }

  processGpsData(data: GPSData): void {
    if (!this.isValidGpsData(data)) {
      return;
    }

    this.vehiclePositions.set(data.vehicle_id, data);

    const matchedRoad = this.matchToRoad(data);
    if (matchedRoad) {
      const speeds = this.roadSpeeds.get(matchedRoad.id) || [];
      speeds.push(data.speed);
      if (speeds.length > 50) {
        speeds.shift();
      }
      this.roadSpeeds.set(matchedRoad.id, speeds);
    }
  }

  private isValidGpsData(data: GPSData): boolean {
    const { minLng, maxLng, minLat, maxLat } = config.cityBounds;
    return (
      data.lng >= minLng &&
      data.lng <= maxLng &&
      data.lat >= minLat &&
      data.lat <= maxLat &&
      data.speed >= 0 &&
      data.speed <= 200
    );
  }

  private matchToRoad(data: GPSData): Road | null {
    const point = turf.point([data.lng, data.lat]);
    let nearestRoad: Road | null = null;
    let nearestDistance = Infinity;

    for (const road of this.roads) {
      try {
        const line = turf.lineString(road.geometry.coordinates);
        const distance = turf.pointToLineDistance(point, line, { units: 'meters' });
        
        if (distance < 50 && distance < nearestDistance) {
          nearestDistance = distance;
          nearestRoad = road;
        }
      } catch (e) {
        continue;
      }
    }

    return nearestRoad;
  }

  start(): void {
    this.snapshotInterval = setInterval(() => {
      this.generateSnapshot();
    }, config.simulation.snapshotInterval);
    console.log('数据处理服务已启动');
  }

  private generateSnapshot(): void {
    const roadStates: RoadState[] = [];
    let totalSpeed = 0;
    let congestionCount = 0;

    for (const road of this.roads) {
      const speeds = this.roadSpeeds.get(road.id) || [];
      const avgSpeed = speeds.length > 0 
        ? speeds.reduce((a, b) => a + b, 0) / speeds.length 
        : road.speed_limit * 0.5;

      const congestionLevel = this.calculateCongestionLevel(avgSpeed, road.speed_limit);
      
      if (congestionLevel >= 3) {
        congestionCount++;
      }

      totalSpeed += avgSpeed;

      roadStates.push({
        road_id: road.id,
        speed: avgSpeed,
        congestion_level: congestionLevel,
        avg_speed: avgSpeed,
        vehicle_count: speeds.length,
      });
    }

    const snapshot: TrafficSnapshot = {
      timestamp: Date.now(),
      road_states: roadStates,
      avg_speed_total: totalSpeed / this.roads.length,
      congestion_ratio: congestionCount / this.roads.length,
      vehicle_count: this.vehiclePositions.size,
      congestion_count: congestionCount,
      total_roads: this.roads.length,
    };

    this.saveSnapshot(snapshot);

    if (this.onSnapshotCallback) {
      this.onSnapshotCallback(snapshot);
    }
  }

  private calculateCongestionLevel(avgSpeed: number, speedLimit: number): number {
    const ratio = avgSpeed / speedLimit;
    if (ratio > 0.67) return 1;
    if (ratio > 0.33) return 2;
    if (ratio > 0.17) return 3;
    return 4;
  }

  private async saveSnapshot(snapshot: TrafficSnapshot): Promise<void> {
    try {
      await pool.query(
        `INSERT INTO traffic_snapshots (id, timestamp, road_states, avg_speed_total, congestion_count, total_roads)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          uuidv4(),
          snapshot.timestamp,
          JSON.stringify(snapshot.road_states),
          snapshot.avg_speed_total,
          snapshot.congestion_count,
          snapshot.total_roads,
        ]
      );
    } catch (e) {
      console.error('保存快照失败:', e);
    }
  }

  onSnapshot(callback: (snapshot: TrafficSnapshot) => void): void {
    this.onSnapshotCallback = callback;
  }

  getVehiclePositions(): GPSData[] {
    return Array.from(this.vehiclePositions.values());
  }

  stop(): void {
    if (this.snapshotInterval) {
      clearInterval(this.snapshotInterval);
    }
  }
}
