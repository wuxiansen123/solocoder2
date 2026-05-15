import { createClient, RedisClientType } from 'redis';

const RETENTION_24H = 86400000;
const TIME_SERIES_KEY = 'road:ts';

export class TimeSeriesService {
  private redisClient: RedisClientType;

  constructor() {
    this.redisClient = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379',
    });
    this.redisClient.connect().catch(console.error);
  }

  async addRoadCongestion(roadId: string, level: number, timestamp?: number): Promise<void> {
    const ts = timestamp || Date.now();
    try {
      await this.redisClient.sendCommand([
        'TS.ADD',
        `${TIME_SERIES_KEY}:${roadId}`,
        '*',
        level.toString(),
        'RETENTION',
        RETENTION_24H.toString(),
      ]);
    } catch (e) {
      console.error('Failed to add time series data:', e);
    }
  }

  async getRoadCongestionRange(
    roadId: string,
    fromTime: number = Date.now() - RETENTION_24H,
    toTime: number = Date.now()
  ): Promise<Array<{ timestamp: number; level: number }>> {
    try {
      const result: any = await this.redisClient.sendCommand([
        'TS.RANGE',
        `${TIME_SERIES_KEY}:${roadId}`,
        fromTime.toString(),
        toTime.toString(),
      ]);

      return result.map((item: any) => ({
        timestamp: parseInt(item[0]),
        level: parseFloat(item[1]),
      }));
    } catch (e) {
      console.error('Failed to get time series range:', e);
      return [];
    }
  }

  async getRoadCongestionLatest(roadId: string): Promise<{ timestamp: number; level: number } | null> {
    try {
      const result: any = await this.redisClient.sendCommand([
        'TS.GET',
        `${TIME_SERIES_KEY}:${roadId}`,
      ]);
      if (result && result.length >= 2) {
        return {
          timestamp: parseInt(result[0]),
          level: parseFloat(result[1]),
        };
      }
      return null;
    } catch (e) {
      console.error('Failed to get latest time series:', e);
      return null;
    }
  }

  async batchAddRoadCongestion(
    roadData: Array<{ roadId: string; level: number; timestamp?: number }>
  ): Promise<void> {
    if (roadData.length === 0) return;

    try {
      const multi = this.redisClient.multi();
      roadData.forEach(({ roadId, level, timestamp }) => {
        const ts = timestamp || Date.now();
        multi.sendCommand([
          'TS.ADD',
          `${TIME_SERIES_KEY}:${roadId}`,
          ts.toString(),
          level.toString(),
          'RETENTION',
          RETENTION_24H.toString(),
        ]);
      });
      await multi.exec();
    } catch (e) {
      console.error('Failed to batch add time series data:', e);
    }
  }

  async getCongestionStats(roadId: string): Promise<{
    avg: number;
    max: number;
    min: number;
    count: number;
  }> {
    try {
      const data = await this.getRoadCongestionRange(roadId);
      if (data.length === 0) {
        return { avg: 0, max: 0, min: 0, count: 0 };
      }

      const levels = data.map((d) => d.level);
      return {
        avg: levels.reduce((a, b) => a + b, 0) / levels.length,
        max: Math.max(...levels),
        min: Math.min(...levels),
        count: levels.length,
      };
    } catch (e) {
      console.error('Failed to get congestion stats:', e);
      return { avg: 0, max: 0, min: 0, count: 0 };
    }
  }

  async deleteRoadSeries(roadId: string): Promise<void> {
    try {
      await this.redisClient.del(`${TIME_SERIES_KEY}:${roadId}`);
    } catch (e) {
      console.error('Failed to delete road series:', e);
    }
  }

  stop(): void {
    this.redisClient.disconnect();
  }
}
