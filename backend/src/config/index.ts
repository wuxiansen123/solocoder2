import dotenv from 'dotenv';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3001'),
  wsPort: parseInt(process.env.WS_PORT || '3002'),
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: parseInt(process.env.DB_PORT || '5432'),
    user: process.env.DB_USER || 'traffic',
    password: process.env.DB_PASSWORD || 'traffic123',
    database: process.env.DB_NAME || 'smart_traffic',
  },
  mqtt: {
    port: parseInt(process.env.MQTT_PORT || '1883'),
  },
  simulation: {
    vehicleCount: 2000,
    gpsInterval: 5000,
    snapshotInterval: 10000,
    eventIntervalMin: 30 * 60 * 1000,
    eventIntervalMax: 60 * 60 * 1000,
  },
  cityBounds: {
    minLng: 116.2,
    maxLng: 116.6,
    minLat: 39.8,
    maxLat: 40.1,
    centerLng: 116.4,
    centerLat: 39.95,
  },
};
