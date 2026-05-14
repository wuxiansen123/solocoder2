function area(p0, p1, p2) {
  return Math.abs(
    (p0.x - p2.x) * (p1.y - p0.y) - (p0.x - p1.y) * (p2.y - p0.y)
  ) * 0.5;
}

function lttb(data, threshold) {
  if (!data || data.length === 0) return [];
  if (data.length <= threshold) return data;

  const sampled = [];
  const bucketSize = (data.length - 2) / (threshold - 2);

  sampled.push(data[0]);
  let prevIndex = 0;

  for (let i = 0; i < threshold - 2; i++) {
    const bucketStart = Math.floor((i + 1) * bucketSize) + 1;
    const bucketEnd = Math.floor((i + 2) * bucketSize) + 1;

    let bucketEndIdx = Math.min(bucketEnd, data.length - 1);
    let avgX = 0, avgY = 0;

    for (let j = bucketStart; j < bucketEndIdx; j++) {
      avgX += data[j].x;
      avgY += data[j].y;
    }
    const bucketRange = bucketEndIdx - bucketStart;
    avgX /= bucketRange;
    avgY /= bucketRange;

    let maxArea = -1;
    let maxAreaIndex = bucketStart;

    const prevPoint = data[prevIndex];
    const avgPoint = { x: avgX, y: avgY };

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

function lttbPoints(points, threshold = 1000) {
  if (points.length <= threshold) return points;

  const formatted = points.map((p, idx) => ({
    x: p.x !== undefined ? p.x : idx,
    y: p.y !== undefined ? p.y : p.value || 0,
    original: p,
  }));

  const sampled = lttb(formatted, threshold);
  return sampled.map((s) => s.original);
}

function downsampleGrid(points, targetCount) {
  if (points.length <= targetCount) return points;

  const bucketSize = Math.ceil(points.length / targetCount);
  const buckets = [];

  for (let i = 0; i < points.length; i += bucketSize) {
    const bucket = points.slice(i, Math.min(i + bucketSize, points.length));

    if (bucket.length === 0) continue;
    if (bucket.length === 1) {
      buckets.push(bucket[0]);
      continue;
    }

    const min = bucket.reduce((a, b) =>
      (a.y !== undefined ? a.y : a.value || 0) < (b.y !== undefined ? b.y : b.value || 0) ? a : b
    );
    const max = bucket.reduce((a, b) =>
      (a.y !== undefined ? a.y : a.value || 0) > (b.y !== undefined ? b.y : b.value || 0) ? a : b
    );

    buckets.push(min === max ? bucket[0] : min);
    buckets.push(bucket[bucket.length - 1]);
  }

  return buckets;
}

function downsampleByTime(points, intervalMs) {
  if (points.length === 0) return points;

  const buckets = new Map();

  for (const point of points) {
    const time = point.timestamp || point.x || point.time;
    const value = point.value || point.y;

    if (!time) continue;

    const ts = new Date(time).getTime();
    const bucketKey = Math.floor(ts / intervalMs) * intervalMs;

    if (!buckets.has(bucketKey)) {
      buckets.set(bucketKey, {
        timestamp: bucketKey,
        values: [],
      });
    }
    buckets.get(bucketKey).values.push(value !== undefined ? Number(value) : 0);
  }

  const result = [];
  for (const [key, bucket] of buckets) {
    const values = bucket.values;
    result.push({
      timestamp: new Date(key).toISOString(),
      value: values.reduce((a, b) => a + b, 0) / values.length,
      min: Math.min(...values),
      max: Math.max(...values),
      count: values.length,
    });
  }

  return result.sort((a, b) => a.timestamp.localeCompare(b.timestamp));
}

function calculateDataMetrics(data) {
  if (!data || data.length === 0) {
    return { count: 0, min: null, max: null, avg: null, size: 0 };
  }

  const values = data
    .map((d) => d.value !== undefined ? Number(d.value) : d.y !== undefined ? Number(d.y) : null)
    .filter((v) => v !== null && !isNaN(v));

  const count = data.length;
  const size = JSON.stringify(data).length;

  if (values.length === 0) {
    return { count, min: null, max: null, avg: null, size };
  }

  return {
    count,
    min: Math.min(...values),
    max: Math.max(...values),
    avg: values.reduce((a, b) => a + b, 0) / values.length,
    size,
  };
}

module.exports = {
  lttb,
  lttbPoints,
  downsampleGrid,
  downsampleByTime,
  calculateDataMetrics,
};
