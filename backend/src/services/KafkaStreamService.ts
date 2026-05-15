import { Kafka, Producer, Consumer, EachMessagePayload } from 'kafkajs';
import { VehiclePosition } from '../types';

const KAFKA_TOPICS = {
  GPS_RAW: 'gps-raw',
  GPS_CLEAN: 'gps-clean',
  GPS_MATCHED: 'gps-matched',
  TRAFFIC_SNAPSHOT: 'traffic-snapshot',
};

interface RawGpsMessage {
  vehicle_id: string;
  lng: number;
  lat: number;
  speed: number;
  direction: number;
  timestamp: number;
}

interface CleanGpsMessage extends RawGpsMessage {
  quality_score: number;
  is_valid: boolean;
}

export class KafkaStreamService {
  private kafka: Kafka;
  private producer: Producer;
  private consumers: Map<string, Consumer> = new Map();
  private running: boolean = false;

  constructor(brokers: string[] = ['localhost:9092']) {
    this.kafka = new Kafka({
      clientId: 'traffic-stream',
      brokers,
    });
    this.producer = this.kafka.producer();
  }

  async start(): Promise<void> {
    await this.producer.connect();
    this.running = true;
    console.log('Kafka stream service started');
  }

  async stop(): Promise<void> {
    this.running = false;
    await this.producer.disconnect();
    for (const consumer of this.consumers.values()) {
      await consumer.disconnect();
    }
    this.consumers.clear();
    console.log('Kafka stream service stopped');
  }

  async publishRawGps(data: RawGpsMessage): Promise<void> {
    await this.producer.send({
      topic: KAFKA_TOPICS.GPS_RAW,
      messages: [{ value: JSON.stringify(data) }],
    });
  }

  async publishBatchRawGps(batch: RawGpsMessage[]): Promise<void> {
    if (batch.length === 0) return;
    await this.producer.send({
      topic: KAFKA_TOPICS.GPS_RAW,
      messages: batch.map((d) => ({ value: JSON.stringify(d) })),
    });
  }

  private cleanGpsData(raw: RawGpsMessage): CleanGpsMessage {
    let qualityScore = 1.0;

    if (raw.speed < 0 || raw.speed > 200) qualityScore *= 0.5;
    if (raw.direction < 0 || raw.direction > 360) qualityScore *= 0.7;
    if (raw.lng < 73 || raw.lng > 135 || raw.lat < 4 || raw.lat > 53) qualityScore = 0;

    return {
      ...raw,
      quality_score: qualityScore,
      is_valid: qualityScore >= 0.5,
    };
  }

  async startCleaningService(): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: 'cleaning-service' });
    this.consumers.set('cleaning', consumer);

    await consumer.connect();
    await consumer.subscribe({ topic: KAFKA_TOPICS.GPS_RAW, fromBeginning: false });

    await consumer.run({
      eachMessage: async ({ message }: EachMessagePayload) => {
        if (!message.value) return;

        try {
          const raw = JSON.parse(message.value.toString()) as RawGpsMessage;
          const cleaned = this.cleanGpsData(raw);

          if (cleaned.is_valid) {
            await this.producer.send({
              topic: KAFKA_TOPICS.GPS_CLEAN,
              messages: [{ value: JSON.stringify(cleaned) }],
            });
          }
        } catch (e) {
          console.error('Error cleaning GPS data:', e);
        }
      },
    });

    console.log('GPS cleaning service started');
  }

  async startMatchingService(): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: 'matching-service' });
    this.consumers.set('matching', consumer);

    await consumer.connect();
    await consumer.subscribe({ topic: KAFKA_TOPICS.GPS_CLEAN, fromBeginning: false });

    await consumer.run({
      eachMessage: async ({ message }: EachMessagePayload) => {
        if (!message.value) return;

        try {
          const cleaned = JSON.parse(message.value.toString()) as CleanGpsMessage;

          const matched: VehiclePosition = {
            vehicle_id: cleaned.vehicle_id,
            lng: cleaned.lng,
            lat: cleaned.lat,
            speed: cleaned.speed,
            direction: cleaned.direction,
          };

          await this.producer.send({
            topic: KAFKA_TOPICS.GPS_MATCHED,
            messages: [{ value: JSON.stringify(matched) }],
          });
        } catch (e) {
          console.error('Error matching GPS data:', e);
        }
      },
    });

    console.log('GPS matching service started');
  }

  async createSnapshotConsumer(
    handler: (vehicles: VehiclePosition[]) => void
  ): Promise<void> {
    const consumer = this.kafka.consumer({ groupId: 'snapshot-service' });
    this.consumers.set('snapshot', consumer);

    const vehicleBuffer: Map<string, VehiclePosition> = new Map();
    let lastSnapshot = Date.now();
    const SNAPSHOT_INTERVAL = 10000;

    await consumer.connect();
    await consumer.subscribe({ topic: KAFKA_TOPICS.GPS_MATCHED, fromBeginning: false });

    await consumer.run({
      eachMessage: async ({ message }: EachMessagePayload) => {
        if (!message.value) return;

        try {
          const vehicle = JSON.parse(message.value.toString()) as VehiclePosition;
          vehicleBuffer.set(vehicle.vehicle_id, vehicle);

          const now = Date.now();
          if (now - lastSnapshot >= SNAPSHOT_INTERVAL) {
            handler(Array.from(vehicleBuffer.values()));
            vehicleBuffer.clear();
            lastSnapshot = now;
          }
        } catch (e) {
          console.error('Error in snapshot consumer:', e);
        }
      },
    });

    console.log('Snapshot consumer started');
  }

  isRunning(): boolean {
    return this.running;
  }
}
