import { TrafficSnapshot } from '../types';

const WINDOW_SIZE = 60;
const PRELOAD_BATCH_SIZE = 10;

export class ReplayService {
  private snapshotCache: Map<number, TrafficSnapshot> = new Map();
  private sortedTimestamps: number[] = [];
  private currentWindowStart = 0;
  private currentWindowEnd = 0;

  addSnapshot(snapshot: TrafficSnapshot): void {
    this.snapshotCache.set(snapshot.timestamp, snapshot);
    this.insertSorted(snapshot.timestamp);

    if (this.snapshotCache.size > WINDOW_SIZE * 2) {
      this.trimCache();
    }
  }

  private insertSorted(timestamp: number): void {
    let left = 0;
    let right = this.sortedTimestamps.length;
    while (left < right) {
      const mid = Math.floor((left + right) / 2);
      if (this.sortedTimestamps[mid] < timestamp) {
        left = mid + 1;
      } else {
        right = mid;
      }
    }
    this.sortedTimestamps.splice(left, 0, timestamp);
  }

  private trimCache(): void {
    const toRemove = this.sortedTimestamps.splice(0, this.sortedTimestamps.length - WINDOW_SIZE);
    toRemove.forEach((ts) => this.snapshotCache.delete(ts));
  }

  getSnapshotAt(timestamp: number): TrafficSnapshot | null {
    if (this.snapshotCache.has(timestamp)) {
      return this.snapshotCache.get(timestamp)!;
    }

    const nearest = this.findNearestTimestamp(timestamp);
    return nearest ? this.snapshotCache.get(nearest) || null : null;
  }

  private findNearestTimestamp(target: number): number | null {
    if (this.sortedTimestamps.length === 0) return null;

    let left = 0;
    let right = this.sortedTimestamps.length - 1;

    while (left <= right) {
      const mid = Math.floor((left + right) / 2);
      if (this.sortedTimestamps[mid] === target) {
        return target;
      } else if (this.sortedTimestamps[mid] < target) {
        left = mid + 1;
      } else {
        right = mid - 1;
      }
    }

    if (left >= this.sortedTimestamps.length) return this.sortedTimestamps[this.sortedTimestamps.length - 1];
    if (right < 0) return this.sortedTimestamps[0];

    const leftDiff = target - this.sortedTimestamps[right];
    const rightDiff = this.sortedTimestamps[left] - target;

    return leftDiff < rightDiff ? this.sortedTimestamps[right] : this.sortedTimestamps[left];
  }

  getSnapshotRange(startTime: number, endTime: number): TrafficSnapshot[] {
    const result: TrafficSnapshot[] = [];
    for (const ts of this.sortedTimestamps) {
      if (ts >= startTime && ts <= endTime) {
        const snapshot = this.snapshotCache.get(ts);
        if (snapshot) {
          result.push(snapshot);
        }
      }
      if (ts > endTime) break;
    }
    return result;
  }

  preloadWindow(centerTime: number, windowMinutes: number = 10): void {
    const windowMs = windowMinutes * 60 * 1000;
    this.currentWindowStart = centerTime - windowMs;
    this.currentWindowEnd = centerTime + windowMs;
  }

  isInWindow(timestamp: number): boolean {
    return timestamp >= this.currentWindowStart && timestamp <= this.currentWindowEnd;
  }

  getCachedCount(): number {
    return this.snapshotCache.size;
  }

  clearCache(): void {
    this.snapshotCache.clear();
    this.sortedTimestamps = [];
  }

  async* paginateSnapshots(batchSize: number = PRELOAD_BATCH_SIZE): AsyncGenerator<TrafficSnapshot[], void, unknown> {
    for (let i = 0; i < this.sortedTimestamps.length; i += batchSize) {
      const batch: TrafficSnapshot[] = [];
      for (let j = i; j < Math.min(i + batchSize, this.sortedTimestamps.length); j++) {
        const snapshot = this.snapshotCache.get(this.sortedTimestamps[j]);
        if (snapshot) {
          batch.push(snapshot);
        }
      }
      if (batch.length > 0) {
        yield batch;
      }
    }
  }
}
