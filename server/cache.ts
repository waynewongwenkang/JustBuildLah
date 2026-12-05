import crypto from 'node:crypto';
import fs from 'node:fs';
import fsPromises from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

export type LiveCacheEndpoint = 'search' | 'commercial' | 'opportunities' | 'patents';

interface CacheEntry<T> {
  value: T;
  createdAt: number;
  expiresAt: number;
}

interface PersistedCacheEnvelope {
  version: number;
  updatedAt: string;
  entries: Record<string, CacheEntry<unknown>>;
}

export const DEFAULT_LIVE_CACHE_PATH = path.join(
  os.tmpdir(),
  'techforesight-cache',
  'live-intelligence-cache.json'
);

export function normalizeCacheSegment(input: string): string {
  return input.trim().toLowerCase().replace(/\s+/g, ' ');
}

/**
 * Standard live cache key format:
 * `${endpoint}:${normalizedQueryOrClusterId}:${startYear}-${endYear}`
 */
export function buildLiveCacheKey(
  endpoint: LiveCacheEndpoint,
  queryOrClusterId: string,
  startYear: number,
  endYear: number
): string {
  return `${endpoint}:${normalizeCacheSegment(queryOrClusterId)}:${startYear}-${endYear}`;
}

export interface CacheLoadResult<T> {
  value: T;
  cached: boolean;
  retrievedAt: string;
}

/**
 * In-memory Map cache backed by atomic JSON persistence in os.tmpdir()
 * plus an in-flight Promise map that deduplicates concurrent live requests.
 */
export class ForesightServerCache {
  private store = new Map<string, CacheEntry<unknown>>();
  private inFlight = new Map<string, Promise<CacheLoadResult<unknown>>>();
  private persistChain: Promise<void> = Promise.resolve();
  private readonly defaultTtlMs: number;
  private readonly maxEntries: number;
  private readonly persistPath: string | null;

  constructor(
    defaultTtlMs = 24 * 60 * 60 * 1000,
    maxEntries = 300,
    persistPath: string | null = DEFAULT_LIVE_CACHE_PATH
  ) {
    this.defaultTtlMs = defaultTtlMs;
    this.maxEntries = maxEntries;
    this.persistPath = persistPath;
    this.loadFromDiskSync();
  }

  private loadFromDiskSync(): void {
    if (!this.persistPath) return;
    try {
      if (!fs.existsSync(this.persistPath)) return;
      const raw = fs.readFileSync(this.persistPath, 'utf8');
      if (!raw.trim()) return;
      const parsed = JSON.parse(raw) as Partial<PersistedCacheEnvelope>;
      if (!parsed || typeof parsed !== 'object' || !parsed.entries) return;
      const now = Date.now();
      for (const [key, entry] of Object.entries(parsed.entries)) {
        if (
          entry &&
          typeof entry === 'object' &&
          typeof entry.expiresAt === 'number' &&
          typeof entry.createdAt === 'number' &&
          entry.expiresAt > now
        ) {
          this.store.set(key, entry);
        }
      }
    } catch {
      // Ignore corrupt/unreadable cache file on boot
    }
  }

  private schedulePersist(): void {
    if (!this.persistPath) return;
    const targetPath = this.persistPath;
    this.persistChain = this.persistChain
      .then(async () => {
        const entries: Record<string, CacheEntry<unknown>> = {};
        const now = Date.now();
        for (const [key, entry] of this.store.entries()) {
          if (entry.expiresAt > now) {
            entries[key] = entry;
          }
        }
        const payload: PersistedCacheEnvelope = {
          version: 1,
          updatedAt: new Date().toISOString(),
          entries,
        };
        await fsPromises.mkdir(path.dirname(targetPath), { recursive: true });
        const tmpPath = `${targetPath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
        await fsPromises.writeFile(tmpPath, JSON.stringify(payload), 'utf8');
        await fsPromises.rename(tmpPath, targetPath);
      })
      .catch(() => {
        // Never crash server if disk persistence fails
      });
  }

  /** Wait for any pending background disk writes (primarily for tests). */
  async flushPersistence(): Promise<void> {
    await this.persistChain;
  }

  get<T>(key: string): { value: T; createdAt: string } | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
      this.store.delete(key);
      this.schedulePersist();
      return null;
    }
    return {
      value: entry.value as T,
      createdAt: new Date(entry.createdAt).toISOString(),
    };
  }

  set<T>(key: string, value: T, ttlMs?: number): string {
    if (this.store.size >= this.maxEntries && !this.store.has(key)) {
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
    this.schedulePersist();
    return new Date(now).toISOString();
  }

  /**
   * Cache-or-load with concurrent in-flight Promise deduplication.
   * When forceRefresh is true, bypasses the cached entry and overwrites it on success.
   */
  async getOrLoad<T>(
    key: string,
    options: {
      forceRefresh?: boolean;
      ttlMs?: number;
      shouldCache?: (value: T) => boolean;
    },
    loader: () => Promise<T>
  ): Promise<CacheLoadResult<T>> {
    const forceRefresh = Boolean(options.forceRefresh);
    if (!forceRefresh) {
      const hit = this.get<T>(key);
      if (hit) {
        return {
          value: hit.value,
          cached: true,
          retrievedAt: hit.createdAt,
        };
      }
    }

    const flightKey = forceRefresh ? `${key}::refresh` : key;
    const existingFlight = this.inFlight.get(flightKey) ?? (!forceRefresh ? this.inFlight.get(`${key}::refresh`) : undefined);
    if (existingFlight) {
      return existingFlight as Promise<CacheLoadResult<T>>;
    }

    const runPromise: Promise<CacheLoadResult<T>> = (async () => {
      const value = await loader();
      const shouldCache = options.shouldCache ? options.shouldCache(value) : true;
      const retrievedAt = shouldCache
        ? this.set(key, value, options.ttlMs)
        : new Date().toISOString();
      return {
        value,
        cached: false,
        retrievedAt,
      };
    })().finally(() => {
      this.inFlight.delete(flightKey);
    });

    this.inFlight.set(flightKey, runPromise as Promise<CacheLoadResult<unknown>>);
    return runPromise;
  }

  clear(): void {
    this.store.clear();
    this.schedulePersist();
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
