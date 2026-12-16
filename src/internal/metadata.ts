/**
 * Build-time video metadata.
 *
 * Runs only while Astro renders pages (dev server or `astro build`); nothing in
 * here reaches the browser. Every video is written to a JSON cache (default
 * `.cache/astro-consent-embed/youtube.json`). Commit that file and builds only
 * call YouTube for videos that are new.
 *
 * Two sources, no scraping:
 * - the YouTube Data API v3, when a key is configured: title, channel, upload
 *   date, duration, description and the exact list of thumbnails
 * - the keyless oEmbed endpoint otherwise: title and channel; the best
 *   thumbnail is found with HEAD requests against i.ytimg.com
 */

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export interface Thumbnail {
  url: string;
  width: number;
  height: number;
}

export interface VideoInfo {
  id: string;
  title: string | null;
  channel: string | null;
  channelUrl: string | null;
  description: string | null;
  /** ISO 8601 date-time, only from the Data API. */
  uploadDate: string | null;
  /** ISO 8601 duration (`PT4M5S`), only from the Data API. */
  duration: string | null;
  thumbnail: Thumbnail | null;
  source: 'oembed' | 'api';
  fetchedAt: string;
}

export interface MetadataOptions {
  cachePath: string;
  refresh: boolean;
  offline: boolean;
  apiKey?: string;
  /** Injected in tests. */
  fetch?: typeof fetch;
  /** Injected in tests. */
  now?: () => Date;
  warn?: (message: string) => void;
}

/** Where the integration leaves an `apiKey` given in astro.config, so it never lands in a bundle. */
export const API_KEY_SYMBOL = Symbol.for('astro-consent-embed:api-key');

const USER_AGENT = 'astro-consent-embed (build-time metadata)';
const TIMEOUT_MS = 10_000;

/** Thumbnail files every video has, best first, with their fixed sizes. */
export const THUMBNAIL_CANDIDATES: ReadonlyArray<{ file: string; width: number; height: number }> =
  [
    { file: 'maxresdefault.jpg', width: 1280, height: 720 },
    { file: 'sddefault.jpg', width: 640, height: 480 },
    { file: 'hqdefault.jpg', width: 480, height: 360 },
  ];

export const thumbnailUrl = (id: string, file: string): string =>
  `https://i.ytimg.com/vi/${id}/${file}`;

// ---------------------------------------------------------------------------
// Cache file
// ---------------------------------------------------------------------------

type CacheFile = Record<string, VideoInfo>;

const caches = new Map<string, CacheFile>();

function loadCache(path: string): CacheFile {
  let cache = caches.get(path);
  if (cache) return cache;
  try {
    cache = JSON.parse(readFileSync(path, 'utf-8')) as CacheFile;
  } catch {
    cache = {};
  }
  caches.set(path, cache);
  return cache;
}

function saveCache(path: string, cache: CacheFile): void {
  const sorted = Object.fromEntries(Object.entries(cache).sort(([a], [b]) => a.localeCompare(b)));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(sorted, null, 2)}\n`);
}

/** Forget loaded cache files (tests). */
export function resetMetadataState(): void {
  caches.clear();
  inflight.clear();
  warned.clear();
}

// ---------------------------------------------------------------------------
// Fetching
// ---------------------------------------------------------------------------

async function request(
  doFetch: typeof fetch,
  url: string,
  method: 'GET' | 'HEAD' = 'GET',
): Promise<Response> {
  return doFetch(url, {
    method,
    headers: { 'User-Agent': USER_AGENT, Accept: method === 'GET' ? 'application/json' : '*/*' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
}

class FetchError extends Error {
  constructor(
    message: string,
    /** The video does not exist, is private or cannot be embedded. */
    readonly missing = false,
  ) {
    super(message);
  }
}

interface ApiThumb {
  url: string;
  width: number;
  height: number;
}

interface ApiResponse {
  items?: Array<{
    snippet?: {
      title?: string;
      description?: string;
      channelTitle?: string;
      channelId?: string;
      publishedAt?: string;
      thumbnails?: Record<string, ApiThumb | undefined>;
    };
    contentDetails?: { duration?: string };
    status?: { embeddable?: boolean; privacyStatus?: string };
  }>;
}

export function pickApiThumbnail(
  thumbs: Record<string, ApiThumb | undefined> | undefined,
): Thumbnail | null {
  if (!thumbs) return null;
  for (const key of ['maxres', 'standard', 'high', 'medium', 'default']) {
    const thumb = thumbs[key];
    if (thumb?.url && thumb.width && thumb.height) {
      return { url: thumb.url, width: thumb.width, height: thumb.height };
    }
  }
  return null;
}

async function fromApi(
  id: string,
  apiKey: string,
  doFetch: typeof fetch,
  now: Date,
): Promise<VideoInfo> {
  const url =
    'https://www.googleapis.com/youtube/v3/videos?part=snippet,contentDetails,status' +
    `&id=${encodeURIComponent(id)}&key=${encodeURIComponent(apiKey)}`;
  const res = await request(doFetch, url);
  // The URL holds the key, so errors only name the status.
  if (!res.ok) throw new FetchError(`YouTube Data API answered ${res.status}`);
  const body = (await res.json()) as ApiResponse;
  const item = body.items?.[0];
  if (!item?.snippet) throw new FetchError('the Data API does not know this video', true);
  if (item.status?.embeddable === false) {
    throw new FetchError('the owner turned off embedding for this video', true);
  }
  const { snippet } = item;
  return {
    id,
    title: snippet.title ?? null,
    channel: snippet.channelTitle ?? null,
    channelUrl: snippet.channelId ? `https://www.youtube.com/channel/${snippet.channelId}` : null,
    description: snippet.description?.trim() || null,
    uploadDate: snippet.publishedAt ?? null,
    duration: item.contentDetails?.duration ?? null,
    thumbnail: pickApiThumbnail(snippet.thumbnails),
    source: 'api',
    fetchedAt: now.toISOString(),
  };
}

/** The first thumbnail file that exists, probed with HEAD requests. */
export async function probeThumbnail(id: string, doFetch: typeof fetch): Promise<Thumbnail | null> {
  for (const candidate of THUMBNAIL_CANDIDATES) {
    const url = thumbnailUrl(id, candidate.file);
    try {
      const res = await request(doFetch, url, 'HEAD');
      if (res.ok) return { url, width: candidate.width, height: candidate.height };
    } catch {
      // Try the next size.
    }
  }
  return null;
}

interface OEmbedResponse {
  title?: string;
  author_name?: string;
  author_url?: string;
}

async function fromOEmbed(id: string, doFetch: typeof fetch, now: Date): Promise<VideoInfo> {
  const watch = `https://www.youtube.com/watch?v=${id}`;
  const res = await request(
    doFetch,
    `https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(watch)}`,
  );
  if (res.status === 401 || res.status === 403) {
    throw new FetchError('the video is private or the owner turned off embedding', true);
  }
  if (res.status === 400 || res.status === 404)
    throw new FetchError('the video does not exist', true);
  if (!res.ok) throw new FetchError(`oEmbed answered ${res.status}`);
  const body = (await res.json()) as OEmbedResponse;
  return {
    id,
    title: body.title ?? null,
    channel: body.author_name ?? null,
    channelUrl: body.author_url ?? null,
    description: null,
    uploadDate: null,
    duration: null,
    thumbnail: await probeThumbnail(id, doFetch),
    source: 'oembed',
    fetchedAt: now.toISOString(),
  };
}

// ---------------------------------------------------------------------------
// Public entry point
// ---------------------------------------------------------------------------

const inflight = new Map<string, Promise<VideoInfo | null>>();
const warned = new Set<string>();

function warnOnce(options: MetadataOptions, id: string, message: string): void {
  const key = `${id}:${message}`;
  if (warned.has(key)) return;
  warned.add(key);
  (options.warn ?? ((m: string) => console.warn(m)))(`[astro-consent-embed] ${id}: ${message}`);
}

function needsFetch(
  cached: VideoInfo | undefined,
  options: MetadataOptions,
  hasKey: boolean,
): boolean {
  if (options.offline) return false;
  if (!cached || options.refresh) return true;
  // A key was added since the entry was written: fetch the date and duration.
  return hasKey && cached.source !== 'api';
}

/**
 * Metadata for one video: from the cache, or fetched and written to the cache.
 * Returns `null` when nothing is cached and the fetch fails; the component then
 * renders with the props alone.
 */
export function getVideoInfo(id: string, options: MetadataOptions): Promise<VideoInfo | null> {
  const key = `${options.cachePath}\0${id}`;
  let pending = inflight.get(key);
  if (!pending) {
    pending = resolveVideoInfo(id, options);
    inflight.set(key, pending);
  }
  return pending;
}

async function resolveVideoInfo(id: string, options: MetadataOptions): Promise<VideoInfo | null> {
  const cache = loadCache(options.cachePath);
  const cached = cache[id];
  const globalKey = (globalThis as Record<symbol, unknown>)[API_KEY_SYMBOL];
  const apiKey =
    options.apiKey ??
    (typeof globalKey === 'string' && globalKey ? globalKey : undefined) ??
    (process.env.YOUTUBE_API_KEY || undefined);
  if (!needsFetch(cached, options, Boolean(apiKey))) return cached ?? null;

  const doFetch = options.fetch ?? fetch;
  const now = (options.now ?? (() => new Date()))();
  try {
    const info = apiKey
      ? await fromApi(id, apiKey, doFetch, now)
      : await fromOEmbed(id, doFetch, now);
    cache[id] = info;
    try {
      saveCache(options.cachePath, cache);
    } catch (error) {
      warnOnce(options, id, `could not write the cache file (${(error as Error).message})`);
    }
    return info;
  } catch (error) {
    const missing = error instanceof FetchError && error.missing;
    const reason = error instanceof Error ? error.message : String(error);
    if (cached) {
      warnOnce(options, id, `${reason}; using the cached data from ${cached.fetchedAt}`);
      return cached;
    }
    warnOnce(
      options,
      id,
      missing
        ? `${reason}. The embed will probably not play.`
        : `could not fetch metadata (${reason}); rendering with the props only`,
    );
    return null;
  }
}
