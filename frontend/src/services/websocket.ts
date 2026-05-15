import { TrafficSnapshot, VehiclePosition } from '../types';

type MessageHandler = {
  onSnapshot?: (snapshot: TrafficSnapshot) => void;
  onVehiclePositions?: (positions: VehiclePosition[]) => void;
};

export class TrafficWebSocket {
  private ws: WebSocket | null = null;
  private handlers: MessageHandler = {};
  private reconnectTimer: NodeJS.Timeout | null = null;
  private url: string;

  constructor(url: string = 'ws://localhost:3002') {
    this.url = url;
  }

  connect(): void {
    try {
      this.ws = new WebSocket(this.url);

      this.ws.onopen = () => {
        console.log('WebSocket 连接已建立');
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
      };

      this.ws.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data);
          this.handleMessage(message);
        } catch (e) {
          console.error('解析 WebSocket 消息失败:', e);
        }
      };

      this.ws.onclose = () => {
        console.log('WebSocket 连接已关闭，5秒后重试...');
        this.scheduleReconnect();
      };

      this.ws.onerror = (error) => {
        console.error('WebSocket 错误:', error);
      };
    } catch (e) {
      console.error('连接 WebSocket 失败:', e);
      this.scheduleReconnect();
    }
  }

  private handleMessage(message: any): void {
    switch (message.type) {
      case 'traffic_snapshot':
        if (this.handlers.onSnapshot) {
          this.handlers.onSnapshot(message.data);
        }
        break;
      case 'vehicle_positions':
        if (this.handlers.onVehiclePositions) {
          this.handlers.onVehiclePositions(message.data);
        }
        break;
      case 'ping':
        this.send({ type: 'pong' });
        break;
    }
  }

  private scheduleReconnect(): void {
    if (!this.reconnectTimer) {
      this.reconnectTimer = setTimeout(() => {
        this.connect();
      }, 5000);
    }
  }

  send(data: any): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  onSnapshot(handler: (snapshot: TrafficSnapshot) => void): void {
    this.handlers.onSnapshot = handler;
  }

  onVehiclePositions(handler: (positions: VehiclePosition[]) => void): void {
    this.handlers.onVehiclePositions = handler;
  }

  subscribe(filter: { district?: string; road_level?: string }): void {
    this.send({
      type: 'subscribe',
      filter,
    });
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
    }
    if (this.ws) {
      this.ws.close();
    }
  }
}
