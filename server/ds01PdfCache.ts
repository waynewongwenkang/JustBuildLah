import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { sanitizeErrorMessage } from './serviceDiagnostics';
import type { Ds01PdfCacheMetadata } from '../src/types/foresight';

export const DS01_PDF_SOURCE_URL =
  'https://content.zukunftsinstitut.de/hubfs/Megatrend-Dokumentation-2025/MegatrendMap2025-Poster-A4.pdf';
export const DS01_PDF_FILE_NAME = 'MegatrendMap2025-Poster-A4.pdf';
export const DS01_PDF_CACHE_DIR = path.join(os.tmpdir(), 'techforesight-cache');
export const DS01_PDF_CACHE_PATH = path.join(DS01_PDF_CACHE_DIR, DS01_PDF_FILE_NAME);

const FETCH_TIMEOUT_MS = 15_000;
const PDF_HEADER = '%PDF-';

export interface Ds01CacheOptions {
  sourceUrl?: string;
  cachePath?: string;
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
}

let lastKnownMetadata: Ds01PdfCacheMetadata | null = null;
let inFlightPromise: Promise<Ds01PdfCacheMetadata> | null = null;
let inFlightForceRefresh = false;

function computeShortSha256(buf: Buffer): string {
  return crypto.createHash('sha256').update(buf).digest('hex').slice(0, 12);
}

function isPdfBuffer(buf: Buffer): boolean {
  return buf.length >= PDF_HEADER.length && buf.subarray(0, 5).toString('ascii') === PDF_HEADER;
}

async function readValidDiskCache(
  cachePath: string,
  sourceUrl: string
): Promise<Ds01PdfCacheMetadata | null> {
  try {
    const [buf, stat] = await Promise.all([fs.readFile(cachePath), fs.stat(cachePath)]);
    if (!isPdfBuffer(buf)) {
      return null;
    }
    return {
      status: 'cached',
      fileName: path.basename(cachePath),
      sourceUrl,
      byteSize: buf.length,
      sha256: computeShortSha256(buf),
      retrievedAt: stat.mtime.toISOString(),
      fromDiskCache: true,
      error: null,
    };
  } catch {
    return null;
  }
}

async function downloadAndCachePdf(
  sourceUrl: string,
  cachePath: string,
  timeoutMs: number,
  fetchImpl: typeof fetch
): Promise<Ds01PdfCacheMetadata> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let tmpPath: string | null = null;

  try {
    const response = await fetchImpl(sourceUrl, {
      method: 'GET',
      redirect: 'follow',
      signal: controller.signal,
      headers: {
        Accept: 'application/pdf,*/*;q=0.8',
        'User-Agent': 'TechForesight-DS01-ReferenceCache/1.0',
      },
    });

    if (!response.ok) {
      throw new Error(`Upstream DS01 PDF returned HTTP ${response.status} ${response.statusText}`.trim());
    }

    const arrayBuffer = await response.arrayBuffer();
    const buf = Buffer.from(arrayBuffer);

    if (!isPdfBuffer(buf)) {
      throw new Error('Downloaded DS01 resource is not a valid PDF document (missing %PDF- header).');
    }

    const cacheDir = path.dirname(cachePath);
    await fs.mkdir(cacheDir, { recursive: true });
    tmpPath = `${cachePath}.${process.pid}.${Date.now()}.${crypto.randomBytes(4).toString('hex')}.tmp`;
    await fs.writeFile(tmpPath, buf);
    await fs.rename(tmpPath, cachePath);
    tmpPath = null;

    return {
      status: 'cached',
      fileName: path.basename(cachePath),
      sourceUrl,
      byteSize: buf.length,
      sha256: computeShortSha256(buf),
      retrievedAt: new Date().toISOString(),
      fromDiskCache: false,
      error: null,
    };
  } catch (err: unknown) {
    if (tmpPath) {
      await fs.unlink(tmpPath).catch(() => undefined);
    }
    const rawMessage =
      err instanceof Error
        ? err.name === 'AbortError'
          ? `Request timed out after ${Math.round(timeoutMs / 1000)}s while fetching DS01 Megatrend Map PDF.`
          : err.message
        : String(err);
    const sanitized = sanitizeErrorMessage(rawMessage) ?? 'Unable to download DS01 Megatrend Map PDF.';

    // If a valid file is already cached on disk (e.g. during a failed manual refresh), keep serving it cleanly
    const existing = await readValidDiskCache(cachePath, sourceUrl);
    if (existing) {
      return {
        ...existing,
        error: `Refresh failed (${sanitized}); continuing with locally cached PDF.`,
      };
    }

    return {
      status: 'unavailable',
      fileName: path.basename(cachePath),
      sourceUrl,
      byteSize: null,
      sha256: null,
      retrievedAt: null,
      fromDiskCache: false,
      error: sanitized,
    };
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Ensures the official Zukunftsinstitut Megatrend Map 2025 PDF is cached locally on disk.
 * - Reuses existing valid disk cache immediately when forceRefresh is false.
 * - Deduplicates concurrent fetches using an in-flight Promise lock.
 * - Validates HTTP status and %PDF- magic bytes and writes atomically.
 * - Falls back cleanly to status: 'unavailable' with a sanitised error if offline.
 */
export async function ensureDs01PdfCached(
  forceRefresh = false,
  options?: Ds01CacheOptions
): Promise<Ds01PdfCacheMetadata> {
  const isDefaultTarget = !options?.cachePath && !options?.sourceUrl && !options?.fetchImpl;
  const sourceUrl = options?.sourceUrl ?? DS01_PDF_SOURCE_URL;
  const cachePath = options?.cachePath ?? DS01_PDF_CACHE_PATH;
  const timeoutMs = options?.timeoutMs ?? FETCH_TIMEOUT_MS;
  const fetchImpl = options?.fetchImpl ?? fetch;

  if (!forceRefresh) {
    const existing = await readValidDiskCache(cachePath, sourceUrl);
    if (existing) {
      if (isDefaultTarget) {
        lastKnownMetadata = existing;
      }
      return existing;
    }
  }

  if (isDefaultTarget && inFlightPromise && (!forceRefresh || inFlightForceRefresh)) {
    return inFlightPromise;
  }

  const run = downloadAndCachePdf(sourceUrl, cachePath, timeoutMs, fetchImpl).then((meta) => {
    if (isDefaultTarget) {
      lastKnownMetadata = meta;
    }
    return meta;
  });

  if (isDefaultTarget) {
    inFlightForceRefresh = forceRefresh;
    inFlightPromise = run.finally(() => {
      inFlightPromise = null;
      inFlightForceRefresh = false;
    });
    return inFlightPromise;
  }

  return run;
}

export function getLastKnownDs01PdfMetadata(): Ds01PdfCacheMetadata | null {
  return lastKnownMetadata;
}

export function resetDs01PdfCacheStateForTests(): void {
  lastKnownMetadata = null;
  inFlightPromise = null;
  inFlightForceRefresh = false;
}

/**
 * Warms the DS01 PDF cache asynchronously on server startup.
 * Never throws or blocks server boot when offline.
 */
export function warmDs01PdfCache(): void {
  void ensureDs01PdfCached(false)
    .then((meta) => {
      if (meta.status === 'cached') {
        console.log(
          `[DS01] Megatrend Map 2025 PDF ready (${meta.fromDiskCache ? 'disk cache' : 'downloaded'}, ${Math.round((meta.byteSize ?? 0) / 1024)} KB, sha256:${meta.sha256})`
        );
      } else {
        console.warn(
          `[DS01] Megatrend Map 2025 PDF unavailable (${meta.error ?? 'unknown error'}); structured DS01 reference taxonomy remains active.`
        );
      }
    })
    .catch(() => {
      // Never crash startup
    });
}
