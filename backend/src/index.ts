import express from 'express';
import cors from 'cors';
import { config } from './config';
import { MqttService } from './services/MqttService';
import { SimulatorService } from './services/SimulatorService';
import { DataProcessorService } from './services/DataProcessorService';
import { WebSocketService } from './services/WebSocketService';
import { TrafficController } from './controllers/TrafficController';
import { createTrafficRouter } from './routes/traffic';
import { createAdvancedRouter } from './routes/advanced';

const app = express();

app.use(cors());
app.use(express.json());

async function main() {
  console.log('智慧城市交通可视化平台 - 后端服务启动中...');

  const mqttService = new MqttService();
  await mqttService.start();

  const simulatorService = new SimulatorService(
    (topic: string, data: any) => mqttService.publish(topic, data)
  );

  const dataProcessorService = new DataProcessorService(simulatorService.getRoads());

  const webSocketService = new WebSocketService();
  webSocketService.start();

  const trafficController = new TrafficController(simulatorService.getRoads());

  app.use('/api/traffic', createTrafficRouter(trafficController));
  app.use('/api/advanced', createAdvancedRouter());

  mqttService.onGpsData((data) => {
    dataProcessorService.processGpsData(data);
  });

  dataProcessorService.onSnapshot((snapshot) => {
    webSocketService.broadcastSnapshot(snapshot);
  });

  simulatorService.onTrafficEvent((event) => {
    trafficController.addEvent(event);
  });

  setInterval(() => {
    const positions = dataProcessorService.getVehiclePositions();
    webSocketService.broadcastVehiclePositions(positions);
  }, config.simulation.gpsInterval);

  simulatorService.start();
  dataProcessorService.start();

  app.listen(config.port, () => {
    console.log(`HTTP 服务已启动，端口: ${config.port}`);
    console.log('API 端点:');
    console.log(`  GET  /api/traffic/roads`);
    console.log(`  GET  /api/traffic/roads/:id`);
    console.log(`  GET  /api/traffic/events`);
    console.log(`  POST /api/traffic/events`);
    console.log(`  GET  /api/traffic/snapshots`);
    console.log(`  GET  /api/traffic/districts`);
    console.log('========================================');
    console.log('后端服务启动完成！');
  });

  process.on('SIGTERM', () => {
    console.log('正在关闭服务...');
    simulatorService.stop();
    dataProcessorService.stop();
    mqttService.stop();
    webSocketService.stop();
    process.exit(0);
  });
}

main().catch(console.error);
