import { v4 as uuidv4 } from 'uuid';
import { config } from '../config';
import { GPSData, Road, TrafficEvent } from '../types';
import * as turf from '@turf/turf';

export class SimulatorService {
  private vehicles: Map<string, {
    id: string;
    currentRoadIndex: number;
    progress: number;
    speed: number;
    direction: number;
  }> = new Map();

  private roads: Road[] = [];
  private mqttPublish: (topic: string, data: any) => void;
  private onEventCallback?: (event: TrafficEvent) => void;
  private gpsInterval?: NodeJS.Timeout;
  private eventInterval?: NodeJS.Timeout;

  constructor(mqttPublish: (topic: string, data: any) => void) {
    this.mqttPublish = mqttPublish;
    this.generateRoads();
    this.initializeVehicles();
  }

  private generateRoads(): void {
    const { centerLng, centerLat, minLng, maxLng, minLat, maxLat } = config.cityBounds;
    
    const roadLevels = [
      { level: 1, count: 10, name: '快速路', speed_limit: 80, lanes: 4 },
      { level: 2, count: 20, name: '主干路', speed_limit: 60, lanes: 3 },
      { level: 3, count: 40, name: '次干路', speed_limit: 40, lanes: 2 },
      { level: 4, count: 80, name: '支路', speed_limit: 30, lanes: 2 },
    ];

    let roadId = 1;
    for (const levelConfig of roadLevels) {
      for (let i = 0; i < levelConfig.count; i++) {
        const isHorizontal = Math.random() > 0.5;
        const startLng = minLng + Math.random() * (maxLng - minLng);
        const startLat = minLat + Math.random() * (maxLat - minLat);
        const length = 0.01 + Math.random() * 0.03;
        
        const coordinates: number[][] = [];
        const steps = 10;
        for (let s = 0; s <= steps; s++) {
          if (isHorizontal) {
            coordinates.push([
              startLng + (length * s / steps) * (Math.random() - 0.5) * 0.3,
              startLat,
            ]);
          } else {
            coordinates.push([
              startLng,
              startLat + (length * s / steps) * (Math.random() - 0.5) * 0.3,
            ]);
          }
        }

        const line = turf.lineString(coordinates);
        const roadLength = turf.length(line, { units: 'meters' });

        this.roads.push({
          id: `road_${roadId++}`,
          name: `${levelConfig.name}${i + 1}号`,
          level: levelConfig.level,
          geometry: {
            type: 'LineString',
            coordinates,
          },
          length: roadLength,
          lanes: levelConfig.lanes,
          speed_limit: levelConfig.speed_limit,
          district_id: `district_${Math.floor(Math.random() * 6) + 1}`,
        });
      }
    }

    console.log(`生成了 ${this.roads.length} 条道路`);
  }

  private initializeVehicles(): void {
    for (let i = 0; i < config.simulation.vehicleCount; i++) {
      const vehicleId = `vehicle_${i + 1}`;
      this.vehicles.set(vehicleId, {
        id: vehicleId,
        currentRoadIndex: Math.floor(Math.random() * this.roads.length),
        progress: Math.random(),
        speed: 30 + Math.random() * 50,
        direction: Math.random() * 360,
      });
    }
    console.log(`初始化了 ${this.vehicles.size} 辆车辆`);
  }

  getRoads(): Road[] {
    return this.roads;
  }

  start(): void {
    this.gpsInterval = setInterval(() => {
      this.generateGPSData();
    }, config.simulation.gpsInterval);

    this.scheduleNextEvent();
    console.log('模拟器服务已启动');
  }

  private generateGPSData(): void {
    const positions: GPSData[] = [];
    
    for (const vehicle of this.vehicles.values()) {
      const road = this.roads[vehicle.currentRoadIndex];
      if (!road) continue;

      const coords = road.geometry.coordinates;
      const totalSegments = coords.length - 1;
      const currentSegment = Math.floor(vehicle.progress * totalSegments);
      const segmentProgress = (vehicle.progress * totalSegments) - currentSegment;

      if (currentSegment < totalSegments) {
        const start = coords[currentSegment];
        const end = coords[currentSegment + 1];
        
        const lng = start[0] + (end[0] - start[0]) * segmentProgress;
        const lat = start[1] + (end[1] - start[1]) * segmentProgress;

        vehicle.direction = Math.atan2(end[1] - start[1], end[0] - start[0]) * 180 / Math.PI;
        
        const baseSpeed = road.speed_limit * (0.3 + Math.random() * 0.9);
        vehicle.speed = baseSpeed * (0.8 + Math.random() * 0.4);

        const gpsData: GPSData = {
          vehicle_id: vehicle.id,
          lng,
          lat,
          speed: vehicle.speed,
          direction: vehicle.direction,
          timestamp: Date.now(),
        };

        positions.push(gpsData);
        this.mqttPublish('gps/raw', gpsData);
      }

      const speedFactor = vehicle.speed / 100000;
      vehicle.progress += speedFactor * (config.simulation.gpsInterval / 1000);
      
      if (vehicle.progress >= 1) {
        vehicle.progress = 0;
        vehicle.currentRoadIndex = Math.floor(Math.random() * this.roads.length);
      }
    }

    this.mqttPublish('vehicle/positions', positions);
  }

  private scheduleNextEvent(): void {
    const delay = config.simulation.eventIntervalMin + 
      Math.random() * (config.simulation.eventIntervalMax - config.simulation.eventIntervalMin);
    
    this.eventInterval = setTimeout(() => {
      this.generateTrafficEvent();
      this.scheduleNextEvent();
    }, delay);
  }

  private generateTrafficEvent(): void {
    const types: Array<'accident' | 'construction' | 'control'> = ['accident', 'construction', 'control'];
    const type = types[Math.floor(Math.random() * types.length)];
    
    const { minLng, maxLng, minLat, maxLat } = config.cityBounds;
    const lng = minLng + Math.random() * (maxLng - minLng);
    const lat = minLat + Math.random() * (maxLat - minLat);

    const descriptions: Record<string, string[]> = {
      accident: ['多车追尾事故', '单车碰撞护栏', '两车剐蹭事故'],
      construction: ['道路维修施工', '管道维修工程', '绿化养护作业'],
      control: ['临时交通管制', '大型活动限流', '道路临时封闭'],
    };

    const event: TrafficEvent = {
      id: uuidv4(),
      type,
      lng,
      lat,
      description: descriptions[type][Math.floor(Math.random() * descriptions[type].length)],
      radius: 300 + Math.random() * 700,
      status: 'active',
      reported_at: new Date(),
      estimated_recovery: new Date(Date.now() + 3600000 + Math.random() * 7200000),
    };

    if (this.onEventCallback) {
      this.onEventCallback(event);
    }

    console.log(`生成交通事件: ${type} - ${event.description}`);
  }

  onTrafficEvent(callback: (event: TrafficEvent) => void): void {
    this.onEventCallback = callback;
  }

  stop(): void {
    if (this.gpsInterval) {
      clearInterval(this.gpsInterval);
    }
    if (this.eventInterval) {
      clearTimeout(this.eventInterval);
    }
  }
}
