export interface DataPoint {
  x?: number | string | Date;
  y?: number;
  value?: number;
  timestamp?: string;
  [key: string]: any;
}

function area(p0: DataPoint, p1: DataPoint, p2: DataPoint): number {
  const x0 = getPointX(p0);
  const x1 = getPointX(p1);
  const x2 = getPointX(p2);
  const y0 = getPointY(p0);
  const y1 = getPointY(p1);

  return Math.abs(
    (x0 - x2) * (y1 - y0) - (x0 - x1) * (y2 - y0)
  ) * 0.5;
}

function getPointX(point: DataPoint): number {
  if (point.x !== undefined) {
    if (typeof point.x === 'number') return point.x;
    if (point.x instanceof Date) return point.x.getTime();
    if (typeof point.x === 'string') {
      const ts = new Date(point.x).getTime();
      if (!isNaN(ts)) return ts;
    }
  }
  if (point.timestamp) {
    return new Date(point.timestamp).getTime();
  }
  return 0;
}

function getPointY(point: DataPoint): number {
  if (point.y !== undefined) return Number(point.y);
  if (point.value !== undefined) return Number(point.value);
  return 0;
}

export function lttb(data: DataPoint[], threshold: number): DataPoint[] {
  if (!data || data.length === 0) return [];
  if (data.length <= threshold) return [...data];

  const sampled: DataPoint[] = [];
  const bucketSize = (data.length - 2) / (threshold - 2);

  sampled.push(data[0]);
  let prevIndex = 0;

  for (let i = 0; i < threshold - 2; i++) {
    const bucketStart = Math.floor((i + 1) * bucketSize) + 1;
    const bucketEnd = Math.floor((i + 2) * bucketSize) + 1;
    const bucketEndIdx = Math.min(bucketEnd, data.length - 1);

    let avgX = 0;
    let avgY = 0;
    let bucketCount = 0;

    for (let j = bucketStart; j < bucketEndIdx; j++) {
      avgX += getPointX(data[j]);
      avgY += getPointY(data[j]);
      bucketCount++;
    }

    if (bucketCount > 0) {
      avgX /= bucketCount;
      avgY /= bucketCount;
    }

    let maxArea = -1;
    let maxAreaIndex = bucketStart;

    const prevPoint = data[prevIndex];
    const avgPoint: DataPoint = { x: avgX, y: avgY };

    for (let j = bucketStart; j < bucketEndIdx; j++) {
      const currentArea = area(prevPoint, data[j], avgPoint);
      if (currentArea > maxArea) {
        maxArea = currentArea;
        maxAreaIndex = j;
      }
    }

    sampled.push(data[maxAreaIndex]);
    prevIndex = maxAreaIndex;
  }

  sampled.push(data[data.length - 1]);

  return sampled;
}

export function downsampleGrid(data: DataPoint[], targetCount: number): DataPoint[] {
  if (data.length <= targetCount) return data;

  const bucketSize = Math.ceil(data.length / targetCount);
  const result: DataPoint[] = [];

  for (let i = 0; i < data.length; i += bucketSize) {
    const bucket = data.slice(i, Math.min(i + bucketSize, data.length));

    if (bucket.length === 0) continue;
    if (bucket.length === 1) {
      result.push(bucket[0]);
      continue;
    }

    const min = bucket.reduce((a, b) =>
      getPointY(a) < getPointY(b) ? a : b
    );
    const max = bucket.reduce((a, b) =>
      getPointY(a) > getPointY(b) ? a : b
    );

    if (min !== max) {
      result.push(min);
    }
    result.push(bucket[bucket.length - 1]);
  }

  return result;
}

export function smartDownsample(
  data: DataPoint[],
  maxPoints: number = 10000,
  targetPoints: number = 1000,
  forceMethod?: 'lttb' | 'grid'
): {
  data: DataPoint[];
  compressed: boolean;
  method: string;
  originalCount: number;
  finalCount: number;
  compressionRatio: number;
} {
  if (!data || data.length === 0) {
    return {
      data: [],
      compressed: false,
      method: 'none',
      originalCount: 0,
      finalCount: 0,
      compressionRatio: 0,
    };
  }

  if (data.length <= maxPoints) {
    return {
      data,
      compressed: false,
      method: 'none',
      originalCount: data.length,
      finalCount: data.length,
      compressionRatio: 0,
    };
  }

  const method = forceMethod || (data.length > 50000 ? 'grid' : 'lttb');

  const downsampled = method === 'lttb'
    ? lttb(data, targetPoints)
    : downsampleGrid(data, targetPoints);

  return {
    data: downsampled,
    compressed: true,
    method,
    originalCount: data.length,
    finalCount: downsampled.length,
    compressionRatio: 1 - downsampled.length / data.length,
  };
}

export function getRendererForDataSize(dataCount: number): 'canvas' | 'svg' {
  return dataCount > 5000 ? 'canvas' : 'svg';
}

export function formatCompressionRatio(ratio: number): string {
  return `${(ratio * 100).toFixed(1)}%`;
}

export function estimateMemoryUsage(data: DataPoint[]): number {
  if (!data || data.length === 0) return 0;
  const averageSize = 64;
  return data.length * averageSize;
}
