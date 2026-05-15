import { WebSocketServer, WebSocket } from 'ws';
import { TrafficSnapshot, VehiclePosition } from '../types';
import { createClient, RedisClientType } from 'redis';

const GRID_SIZE = 1000;
const SNAPSHOT_CACHE_TTL = 12;
const CONGESTION_CACHE_TTL = 60;

interface ClientSession {
  ws: WebSocket;
  subscribedGrids: Set<string>;
  lastSnapshotHash: string;
}

export class OptimizedWebSocketService {
  private wss: WebSocketServer;
  private clients: Map<string, ClientSession> = new Map();
  private redisClient: RedisClientType;
  private lastSnapshot: TrafficSnapshot | null = null;
  private lastRoadStates: Map<string, number> = new Map();

  constructor() {
    this.redisClient = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    });
    this.redisClient.connect().catch(console.error);
    this.wss = new WebSocketServer({ noServer: true });
    this.setupConnectionHandlers();
  }

  private setupConnectionHandlers() {
    this.wss.on('connection', (ws: WebSocket) => {
      const clientId = Math.random().toString(36).substring(7);
      this.clients.set(clientId, {
        ws,
        subscribedGrids: new Set(),
        lastSnapshotHash: '',
      });

      ws.on('message', (data) => {
        this.handleClientMessage(clientId, data);
      });

      ws.on('close', () => {
        this.clients.delete(clientId);
      });

      ws.on('error', (error) => {
        console.error('WebSocket error:', error);
        this.clients.delete(clientId);
      });
    });
  }

  private handleClientMessage(clientId: string, data: Buffer) {
    try {
      const message = JSON.parse(data.toString());
      const session = this.clients.get(clientId);
      if (!session) return;

      switch (message.type) {
        case 'subscribe_grids':
          message.grids.forEach((grid: string) => {
            session.subscribedGrids.add(grid);
          });
          break;
        case 'unsubscribe_grids':
          message.grids.forEach((grid: string) => {
            session.subscribedGrids.delete(grid);
          });
          break;
      }
    } catch (e) {
      console.error('Failed to parse client message:', e);
    }
  }

  private calculateSnapshotHash(snapshot: TrafficSnapshot): string {
    const changedRoads = snapshot.road_states
      .filter((state) => {
        const lastLevel = this.lastRoadStates.get(state.road_id);
        return lastLevel !== state.congestion_level;
      })
      .map((s) => s.road_id)
      .join(',');
    return `${snapshot.timestamp}-${changedRoads}`;
  }

  private getDeltaSnapshot(snapshot: TrafficSnapshot): Partial<TrafficSnapshot> & { isDelta: boolean } {
    const changedRoads = snapshot.road_states.filter((state) => {
      const lastLevel = this.lastRoadStates.get(state.road_id);
      return lastLevel !== state.congestion_level;
    });

    snapshot.road_states.forEach((state) => {
      this.lastRoadStates.set(state.road_id, state.congestion_level);
    });

    if (changedRoads.length < snapshot.road_states.length * 0.1) {
      return {
        isDelta: true,
        timestamp: snapshot.timestamp,
        road_states: changedRoads,
        avg_speed_total: snapshot.avg_speed_total,
        congestion_ratio: snapshot.congestion_ratio,
        vehicle_count: snapshot.vehicle_count,
      };
    }

    return { isDelta: false, ...snapshot };
  }

  broadcastSnapshot(snapshot: TrafficSnapshot) {
    this.lastSnapshot = snapshot;
    const hash = this.calculateSnapshotHash(snapshot);
    const deltaSnapshot = this.getDeltaSnapshot(snapshot);

    this.redisClient.setEx(
      'traffic:latest_snapshot',
      SNAPSHOT_CACHE_TTL,
      JSON.stringify(snapshot)
    );

    const message = {
      type: 'snapshot',
      data: deltaSnapshot,
    };

    const encodedMessage = this.messagePackEncode(message);

    this.clients.forEach((session) => {
      if (session.ws.readyState === WebSocket.OPEN && session.lastSnapshotHash !== hash) {
        session.ws.send(encodedMessage);
        session.lastSnapshotHash = hash;
      }
    });
  }

  broadcastVehiclePositions(vehicles: VehiclePosition[]) {
    const gridVehicles: Map<string, VehiclePosition[]> = new Map();

    vehicles.forEach((vehicle) => {
      const gridKey = this.getGridKey(vehicle.lng, vehicle.lat);
      if (!gridVehicles.has(gridKey)) {
        gridVehicles.set(gridKey, []);
      }
      gridVehicles.get(gridKey)!.push(vehicle);
    });

    this.clients.forEach((session) => {
      if (session.ws.readyState !== WebSocket.OPEN) return;

      const clientVehicles: VehiclePosition[] = [];
      session.subscribedGrids.forEach((grid) => {
        const gridData = gridVehicles.get(grid);
        if (gridData) {
          clientVehicles.push(...gridData);
        }
      });

      if (clientVehicles.length > 0) {
        const message = {
          type: 'vehicles',
          data: clientVehicles.slice(0, 5000),
        };
        session.ws.send(this.messagePackEncode(message));
      }
    });
  }

  private getGridKey(lng: number, lat: number): string {
    const gridX = Math.floor((lng - CITY_CENTER.lng) * SCALE_FACTOR / GRID_SIZE);
    const gridZ = Math.floor((lat - CITY_CENTER.lat) * SCALE_FACTOR / GRID_SIZE);
    return `${gridX},${gridZ}`;
  }

  private messagePackEncode(data: any): Buffer {
    const jsonStr = JSON.stringify(data);
    return Buffer.from(jsonStr);
  }

  attachToServer(server: any) {
    server.on('upgrade', (request: any, socket: any, head: any) => {
      this.wss.handleUpgrade(request, socket, head, (ws) => {
        this.wss.emit('connection', ws, request);
      });
    });
  }

  start(port: number) {
    console.log(`Optimized WebSocket service ready on port ${port}`);
  }

  stop() {
    this.wss.close();
    this.redisClient.disconnect();
  }

  getClientCount(): number {
    return this.clients.size;
  }
}

const CITY_CENTER = { lng: 116.4, lat: 39.95 };
const SCALE_FACTOR = 10000;
