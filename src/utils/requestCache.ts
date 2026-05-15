interface CachedRequest<T> {
  data: T;
  timestamp: number;
}

class RequestCache {
  private cache: Map<string, CachedRequest<any>>;
  private ttl: number;

  constructor(ttl: number = 500) {
    this.cache = new Map();
    this.ttl = ttl;
  }

  generateKey(fnName: string, args: any[]): string {
    return `${fnName}:${JSON.stringify(args)}`;
  }

  get<T>(key: string): T | null {
    const cached = this.cache.get(key);
    if (!cached) return null;

    if (Date.now() - cached.timestamp > this.ttl) {
      this.cache.delete(key);
      return null;
    }

    return cached.data as T;
  }

  set<T>(key: string, data: T): void {
    this.cache.set(key, {
      data,
      timestamp: Date.now()
    });
  }

  clear(): void {
    this.cache.clear();
  }

  clearPrefix(prefix: string): void {
    const keysToDelete: string[] = [];
    for (const key of this.cache.keys()) {
      if (key.startsWith(prefix)) {
        keysToDelete.push(key);
      }
    }
    keysToDelete.forEach(key => this.cache.delete(key));
  }
}

export const requestCache = new RequestCache(500);

export async function withCache<T>(
  fnName: string,
  args: any[],
  fn: () => Promise<T>
): Promise<T> {
  const key = requestCache.generateKey(fnName, args);
  const cached = requestCache.get<T>(key);

  if (cached !== null) {
    return cached;
  }

  const result = await fn();
  requestCache.set(key, result);
  return result;
}
