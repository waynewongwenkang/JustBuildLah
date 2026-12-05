interface CacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
}

/**
 * In-memory server cache keyed by query, classification mapping, historical period, and source version.
 * Reuses retrieved data across S01, S02, and S03 without repeating identical BigQuery or Gemini requests.
 */
export class ForesightServerCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private readonly defaultTtlMs: number;
  private readonly maxEntries: number;

  constructor(defaultTtlMs = 15 * 60 * 1000, maxEntries = 200) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
  }

  get<T>(key: string): { value: T; createdAt: string } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      return null;
    }
    return {
      value: entry.value as T,
      createdAt: new Date(entry.createdAt).toISOString(),
    };
  }

  set<T>(key: string, value: T, ttlMs?: number): void {
    if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) {
        this.store.delete(oldestKey);
      }
    }
    const now = Date.now();
    this.store.set(key, {
      value,
      createdAt: now,
      expiresAt: now + (ttlMs ?? this.defaultTtlMs),
    });
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export function buildCacheKey(parts: Record<string, unknown>): string {
  const sortedKeys = Object.keys(parts).sort();
  const normalized: Record<string, unknown> = {};
  for (const key of sortedKeys) {
    normalized[key] = parts[key];
  }
  return JSON.stringify(normalized);
}

export const liveResponseCache = new ForesightServerCache();
