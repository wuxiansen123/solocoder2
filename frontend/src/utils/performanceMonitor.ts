interface PerformanceMetric {
  name: string;
  value: number;
  unit: string;
  timestamp: number;
  metadata?: Record<string, any>;
}

class PerformanceMonitor {
  private metrics: PerformanceMetric[] = [];
  private maxMetrics: number = 1000;
  private enabled: boolean = false;

  enable(): void {
    this.enabled = true;
  }

  disable(): void {
    this.enabled = false;
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  startTimer(name: string): () => number {
    const startTime = performance.now();
    return () => {
      const duration = performance.now() - startTime;
      this.record(name, duration, 'ms');
      return duration;
    };
  }

  record(name: string, value: number, unit: string = 'ms', metadata?: Record<string, any>): void {
    if (!this.enabled) return;

    const metric: PerformanceMetric = {
      name,
      value,
      unit,
      timestamp: Date.now(),
      metadata,
    };

    this.metrics.push(metric);

    if (this.metrics.length > this.maxMetrics) {
      this.metrics = this.metrics.slice(-this.maxMetrics / 2);
    }
  }

  getMetrics(name?: string): PerformanceMetric[] {
    if (!name) {
      return [...this.metrics];
    }
    return this.metrics.filter((m) => m.name === name);
  }

  getStats(name: string): {
    count: number;
    min: number;
    max: number;
    avg: number;
    median: number;
    p95: number;
    p99: number;
  } | null {
    const values = this.metrics
      .filter((m) => m.name === name)
      .map((m) => m.value)
      .sort((a, b) => a - b);

    if (values.length === 0) {
      return null;
    }

    const sum = values.reduce((a, b) => a + b, 0);
    const medianIndex = Math.floor(values.length / 2);
    const p95Index = Math.floor(values.length * 0.95);
    const p99Index = Math.floor(values.length * 0.99);

    return {
      count: values.length,
      min: values[0],
      max: values[values.length - 1],
      avg: sum / values.length,
      median: values[medianIndex],
      p95: values[p95Index],
      p99: values[p99Index],
    };
  }

  clear(): void {
    this.metrics = [];
  }

  export(): string {
    return JSON.stringify(this.metrics, null, 2);
  }

  compare(before: PerformanceMetric[], after: PerformanceMetric[]): Record<string, any> {
    const beforeMap = new Map<string, PerformanceMetric[]>();
    const afterMap = new Map<string, PerformanceMetric[]>();

    before.forEach((m) => {
      if (!beforeMap.has(m.name)) {
        beforeMap.set(m.name, []);
      }
      beforeMap.get(m.name)!.push(m);
    });

    after.forEach((m) => {
      if (!afterMap.has(m.name)) {
        afterMap.set(m.name, []);
      }
      afterMap.get(m.name)!.push(m);
    });

    const comparison: Record<string, any> = {};

    const allNames = new Set([...beforeMap.keys(), ...afterMap.keys()]);

    allNames.forEach((name) => {
      const beforeValues = beforeMap.get(name)?.map((m) => m.value) || [];
      const afterValues = afterMap.get(name)?.map((m) => m.value) || [];

      const beforeAvg = beforeValues.length > 0
        ? beforeValues.reduce((a, b) => a + b, 0) / beforeValues.length
        : 0;
      const afterAvg = afterValues.length > 0
        ? afterValues.reduce((a, b) => a + b, 0) / afterValues.length
        : 0;

      const improvement = beforeAvg > 0 ? ((beforeAvg - afterAvg) / beforeAvg) * 100 : 0;

      comparison[name] = {
        before: {
          count: beforeValues.length,
          avg: beforeAvg,
          min: beforeValues.length > 0 ? Math.min(...beforeValues) : 0,
          max: beforeValues.length > 0 ? Math.max(...beforeValues) : 0,
        },
        after: {
          count: afterValues.length,
          avg: afterAvg,
          min: afterValues.length > 0 ? Math.min(...afterValues) : 0,
          max: afterValues.length > 0 ? Math.max(...afterValues) : 0,
        },
        improvementPercent: improvement.toFixed(2),
        faster: improvement > 0,
      };
    });

    return comparison;
  }
}

const performanceMonitor = new PerformanceMonitor();

export { performanceMonitor, PerformanceMonitor };
