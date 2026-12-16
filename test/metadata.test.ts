import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getVideoInfo,
  pickApiThumbnail,
  resetMetadataState,
  type MetadataOptions,
  type VideoInfo,
} from '../src/internal/metadata.js';

const ID = 'aqz-KE-bpKQ';
const NOW = () => new Date('2026-12-16T10:00:00Z');

type Handler = (url: string, method: string) => Response | Promise<Response>;

function fakeFetch(handler: Handler) {
  const calls: string[] = [];
  const fn = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url}`);
    return handler(url, method);
  });
  return { fetch: fn as unknown as typeof fetch, calls };
}

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

let dir: string;
let warnings: string[];
const options = (extra: Partial<MetadataOptions> = {}): MetadataOptions => ({
  cachePath: join(dir, 'youtube.json'),
  refresh: false,
  offline: false,
  now: NOW,
  warn: (m) => warnings.push(m),
  ...extra,
});

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ace-'));
  warnings = [];
  resetMetadataState();
  delete process.env.YOUTUBE_API_KEY;
});
afterEach(() => resetMetadataState());

describe('oEmbed (no key)', () => {
  it('fetches title and channel, probes the best thumbnail and writes the cache', async () => {
    const { fetch, calls } = fakeFetch((url, method) => {
      if (url.includes('/oembed'))
        return json({
          title: 'Big Buck Bunny',
          author_name: 'Blender',
          author_url: 'https://www.youtube.com/@BlenderOfficial',
        });
      if (method === 'HEAD' && url.endsWith('maxresdefault.jpg'))
        return new Response(null, { status: 404 });
      if (method === 'HEAD' && url.endsWith('sddefault.jpg'))
        return new Response(null, { status: 200 });
      return new Response(null, { status: 500 });
    });

    const info = await getVideoInfo(ID, options({ fetch }));
    expect(info).toMatchObject({
      title: 'Big Buck Bunny',
      channel: 'Blender',
      thumbnail: { url: `https://i.ytimg.com/vi/${ID}/sddefault.jpg`, width: 640, height: 480 },
      source: 'oembed',
      uploadDate: null,
    });
    expect(calls.filter((c) => c.startsWith('HEAD'))).toHaveLength(2);

    const cached = JSON.parse(readFileSync(join(dir, 'youtube.json'), 'utf-8')) as Record<
      string,
      VideoInfo
    >;
    expect(cached[ID].title).toBe('Big Buck Bunny');
  });

  it('asks only once per video, even when it renders on many pages at once', async () => {
    const { fetch, calls } = fakeFetch((url) =>
      url.includes('/oembed') ? json({ title: 'x' }) : new Response(null, { status: 200 }),
    );
    await Promise.all([1, 2, 3].map(() => getVideoInfo(ID, options({ fetch }))));
    expect(calls.filter((c) => c.includes('/oembed'))).toHaveLength(1);
  });

  it('warns and returns null for a private or missing video', async () => {
    const { fetch } = fakeFetch(() => new Response('Unauthorized', { status: 401 }));
    expect(await getVideoInfo(ID, options({ fetch }))).toBeNull();
    expect(warnings[0]).toMatch(/private or the owner turned off embedding/);
  });
});

describe('cache', () => {
  const entry: VideoInfo = {
    id: ID,
    title: 'Cached title',
    channel: 'Blender',
    channelUrl: null,
    description: null,
    uploadDate: null,
    duration: null,
    thumbnail: { url: `https://i.ytimg.com/vi/${ID}/maxresdefault.jpg`, width: 1280, height: 720 },
    source: 'oembed',
    fetchedAt: '2026-01-01T00:00:00.000Z',
  };

  it('uses the committed cache without any request', async () => {
    writeFileSync(join(dir, 'youtube.json'), JSON.stringify({ [ID]: entry }));
    const { fetch, calls } = fakeFetch(() => json({}));
    expect((await getVideoInfo(ID, options({ fetch })))?.title).toBe('Cached title');
    expect(calls).toHaveLength(0);
  });

  it('keeps the cached entry when a refresh fails', async () => {
    writeFileSync(join(dir, 'youtube.json'), JSON.stringify({ [ID]: entry }));
    const { fetch } = fakeFetch(() => {
      throw new TypeError('fetch failed');
    });
    expect((await getVideoInfo(ID, options({ fetch, refresh: true })))?.title).toBe('Cached title');
    expect(warnings[0]).toMatch(/using the cached data/);
  });

  it('offline mode never fetches', async () => {
    const { fetch, calls } = fakeFetch(() => json({}));
    expect(await getVideoInfo(ID, options({ fetch, offline: true }))).toBeNull();
    expect(calls).toHaveLength(0);
  });

  it('upgrades an oEmbed entry once an API key is there', async () => {
    writeFileSync(join(dir, 'youtube.json'), JSON.stringify({ [ID]: entry }));
    const { fetch, calls } = fakeFetch(() =>
      json({
        items: [
          {
            snippet: {
              title: 'From the API',
              channelTitle: 'Blender',
              channelId: 'UCSMOQeBJ2RAnuFungnQOxLg',
              publishedAt: '2014-11-10T14:05:55Z',
              description: '  Big Buck Bunny  ',
              thumbnails: {
                high: { url: 'https://i.ytimg.com/vi/x/hqdefault.jpg', width: 480, height: 360 },
              },
            },
            contentDetails: { duration: 'PT10M35S' },
            status: { embeddable: true },
          },
        ],
      }),
    );
    const info = await getVideoInfo(ID, options({ fetch, apiKey: 'secret-key' }));
    expect(info).toMatchObject({
      title: 'From the API',
      uploadDate: '2014-11-10T14:05:55Z',
      duration: 'PT10M35S',
      description: 'Big Buck Bunny',
      channelUrl: 'https://www.youtube.com/channel/UCSMOQeBJ2RAnuFungnQOxLg',
      source: 'api',
    });
    expect(calls[0]).toContain('googleapis.com/youtube/v3/videos');
    // The key is never written to the cache file.
    expect(readFileSync(join(dir, 'youtube.json'), 'utf-8')).not.toContain('secret-key');
  });

  it('does not leak the API key into warnings', async () => {
    const { fetch } = fakeFetch(() => json({ error: 'quota' }, 403));
    await getVideoInfo(ID, options({ fetch, apiKey: 'secret-key' }));
    expect(warnings.join('\n')).not.toContain('secret-key');
    expect(warnings[0]).toMatch(/Data API answered 403/);
  });

  it('reports videos with embedding turned off', async () => {
    const { fetch } = fakeFetch(() =>
      json({ items: [{ snippet: { title: 'x' }, status: { embeddable: false } }] }),
    );
    expect(await getVideoInfo(ID, options({ fetch, apiKey: 'k' }))).toBeNull();
    expect(warnings[0]).toMatch(/turned off embedding/);
  });
});

describe('pickApiThumbnail', () => {
  it('takes the largest one the video has', () => {
    expect(
      pickApiThumbnail({
        high: { url: 'h', width: 480, height: 360 },
        maxres: { url: 'm', width: 1280, height: 720 },
      }),
    ).toEqual({ url: 'm', width: 1280, height: 720 });
    expect(pickApiThumbnail({ standard: { url: 's', width: 640, height: 480 } })?.url).toBe('s');
    expect(pickApiThumbnail(undefined)).toBeNull();
  });
});
