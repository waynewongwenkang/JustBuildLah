import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {
  DS01_PDF_FILE_NAME,
  DS01_PDF_SOURCE_URL,
  ensureDs01PdfCached,
} from './ds01PdfCache';

const SAMPLE_PDF_BYTES = Buffer.from('%PDF-1.7\n%TechForesight synthetic test PDF payload\n%%EOF\n', 'utf8');

async function makeTempCachePath(label: string): Promise<string> {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), `ds01-test-${label}-`));
  return path.join(dir, DS01_PDF_FILE_NAME);
}

test('ensureDs01PdfCached downloads, validates %PDF- header, writes atomically, and reuses disk cache', async () => {
  const cachePath = await makeTempCachePath('download-reuse');
  let fetchCalls = 0;

  const mockFetch = (async () => {
    fetchCalls += 1;
    return new Response(SAMPLE_PDF_BYTES, {
      status: 200,
      headers: { 'Content-Type': 'application/pdf' },
    });
  }) as unknown as typeof fetch;

  const first = await ensureDs01PdfCached(false, {
    cachePath,
    sourceUrl: DS01_PDF_SOURCE_URL,
    fetchImpl: mockFetch,
  });
  assert.equal(first.status, 'cached');
  assert.equal(first.fileName, DS01_PDF_FILE_NAME);
  assert.equal(first.sourceUrl, DS01_PDF_SOURCE_URL);
  assert.equal(first.byteSize, SAMPLE_PDF_BYTES.length);
  assert.equal(first.sha256?.length, 12);
  assert.equal(first.fromDiskCache, false);
  assert.equal(fetchCalls, 1);

  // Second call without forceRefresh should reuse disk cache without fetching
  const second = await ensureDs01PdfCached(false, {
    cachePath,
    sourceUrl: DS01_PDF_SOURCE_URL,
    fetchImpl: mockFetch,
  });
  assert.equal(second.status, 'cached');
  assert.equal(second.fromDiskCache, true);
  assert.equal(second.sha256, first.sha256);
  assert.equal(fetchCalls, 1);

  // forceRefresh=true should re-fetch
  const refreshed = await ensureDs01PdfCached(true, {
    cachePath,
    sourceUrl: DS01_PDF_SOURCE_URL,
    fetchImpl: mockFetch,
  });
  assert.equal(refreshed.status, 'cached');
  assert.equal(refreshed.fromDiskCache, false);
  assert.equal(fetchCalls, 2);

  await fs.rm(path.dirname(cachePath), { recursive: true, force: true });
});

test('ensureDs01PdfCached rejects non-PDF payloads and falls back cleanly to unavailable', async () => {
  const cachePath = await makeTempCachePath('non-pdf');

  const mockHtmlFetch = (async () => {
    return new Response('<html>Not a PDF</html>', {
      status: 200,
      headers: { 'Content-Type': 'text/html' },
    });
  }) as unknown as typeof fetch;

  const result = await ensureDs01PdfCached(false, {
    cachePath,
    sourceUrl: DS01_PDF_SOURCE_URL,
    fetchImpl: mockHtmlFetch,
  });

  assert.equal(result.status, 'unavailable');
  assert.equal(result.byteSize, null);
  assert.equal(result.sha256, null);
  assert.ok(result.error?.includes('%PDF-'));

  await fs.rm(path.dirname(cachePath), { recursive: true, force: true });
});

test('ensureDs01PdfCached falls back cleanly to unavailable on network failure without throwing', async () => {
  const cachePath = await makeTempCachePath('offline');

  const mockOfflineFetch = (async () => {
    throw new Error('fetch failed: ENOTFOUND content.zukunftsinstitut.de');
  }) as unknown as typeof fetch;

  const result = await ensureDs01PdfCached(false, {
    cachePath,
    sourceUrl: DS01_PDF_SOURCE_URL,
    fetchImpl: mockOfflineFetch,
  });

  assert.equal(result.status, 'unavailable');
  assert.ok(result.error?.includes('ENOTFOUND'));

  await fs.rm(path.dirname(cachePath), { recursive: true, force: true });
});
