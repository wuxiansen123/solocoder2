import mosca from 'mosca';
import { config } from '../config';
import { GPSData } from '../types';

export class MqttService {
  private broker: mosca.Server;
  private onGpsDataCallback?: (data: GPSData) => void;

  constructor() {
    const settings: mosca.ServerOptions = {
      port: config.mqtt.port,
    };
    this.broker = new mosca.Server(settings);
  }

  async start(): Promise<void> {
    return new Promise((resolve) => {
      this.broker.on('ready', () => {
        console.log(`MQTT Broker 启动成功，端口: ${config.mqtt.port}`);
        this.setupListeners();
        resolve();
      });

      this.broker.on('clientConnected', (client) => {
        console.log('MQTT 客户端连接:', client.id);
      });
    });
  }

  private setupListeners(): void {
    this.broker.on('published', (packet, client) => {
      if (packet.topic === 'gps/raw') {
        try {
          const data: GPSData = JSON.parse(packet.payload.toString());
          if (this.onGpsDataCallback) {
            this.onGpsDataCallback(data);
          }
        } catch (e) {
          console.error('解析 GPS 数据失败:', e);
        }
      }
    });
  }

  onGpsData(callback: (data: GPSData) => void): void {
    this.onGpsDataCallback = callback;
  }

  publish(topic: string, data: any): void {
    const message = {
      topic: topic,
      payload: JSON.stringify(data),
      qos: 0,
      retain: false,
    };
    this.broker.publish(message, () => {});
  }

  publishCleanGps(data: GPSData): void {
    this.publish('gps/clean', data);
  }

  stop(): void {
    this.broker.close();
  }
}
