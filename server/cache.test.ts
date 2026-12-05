import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { buildLiveCacheKey, ForesightServerCache } from './cache';

async function makeTempCacheFile(name: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `tf-cache-test-${name}-`));
  return path.join(dir, 'live-intelligence-cache.json');
}

test('buildLiveCacheKey formats endpoint:normalizedId:startYear-endYear consistently', () => {
  assert.equal(
    buildLiveCacheKey('search', '  Water   Treatment ', 2011, 2025),
    'search:water treatment:2011-2025'
  );
  assert.equal(
    buildLiveCacheKey('commercial', 'LIVE-TC-WATER-MEMB', 2020, 2025),
    'commercial:live-tc-water-memb:2020-2025'
  );
  assert.equal(
    buildLiveCacheKey('opportunities', 'LIVE-TC-WATER-MEMB', 2011, 2025),
    'opportunities:live-tc-water-memb:2011-2025'
  );
});

test('ForesightServerCache persists to disk and reloads cleanly across restarts', async () => {
  const filePath = await makeTempCacheFile('persist');
  const cacheA = new ForesightServerCache(60_000, 100, filePath);
  const key = buildLiveCacheKey('commercial', 'LIVE-TC-01', 2011, 2025);

  const first = await cacheA.getOrLoad(key, {}, async () => ({ items: ['CE1', 'CE2'] }));
  assert.equal(first.cached, false);
  assert.deepEqual(first.value, { items: ['CE1', 'CE2'] });
  await cacheA.flushPersistence();

  // Simulate restart with fresh instance pointing to the same JSON file
  const cacheB = new ForesightServerCache(60_000, 100, filePath);
  const hit = await cacheB.getOrLoad(key, {}, async () => {
    throw new Error('Should not re-fetch when disk cache hit exists');
  });
  assert.equal(hit.cached, true);
  assert.deepEqual(hit.value, { items: ['CE1', 'CE2'] });

  // forceRefresh bypasses and overwrites cache
  const refreshed = await cacheB.getOrLoad(key, { forceRefresh: true }, async () => ({
    items: ['CE3'],
  }));
  assert.equal(refreshed.cached, false);
  assert.deepEqual(refreshed.value, { items: ['CE3'] });
  await cacheB.flushPersistence();

  const cacheC = new ForesightServerCache(60_000, 100, filePath);
  assert.deepEqual(cacheC.get<{ items: string[] }>(key)?.value, { items: ['CE3'] });

  await fs.rm(path.dirname(filePath), { recursive: true, force: true });
});

test('ForesightServerCache deduplicates concurrent in-flight requests for the same key', async () => {
  const filePath = await makeTempCacheFile('dedupe');
  const cache = new ForesightServerCache(60_000, 100, filePath);
  const key = buildLiveCacheKey('opportunities', 'LIVE-TC-01', 2011, 2025);

  let calls = 0;
  const loader = async () => {
    calls += 1;
    await new Promise((r) => setTimeout(r, 35));
    return { count: calls };
  };

  const [r1, r2, r3] = await Promise.all([
    cache.getOrLoad(key, {}, loader),
    cache.getOrLoad(key, {}, loader),
    cache.getOrLoad(key, {}, loader),
  ]);

  assert.equal(calls, 1);
  assert.deepEqual(r1.value, { count: 1 });
  assert.deepEqual(r2.value, { count: 1 });
  assert.deepEqual(r3.value, { count: 1 });

  await cache.flushPersistence();
  await fs.rm(path.dirname(filePath), { recursive: true, force: true });
});
