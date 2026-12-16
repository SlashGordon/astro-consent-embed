import { describe, expect, it } from 'vitest';
import {
  embedUrl,
  jsonForScript,
  parseAspect,
  usableWidths,
  videoObject,
  watchUrl,
} from '../src/internal/embed.js';

describe('embedUrl', () => {
  it('uses youtube-nocookie.com and autoplays after the click', () => {
    expect(embedUrl('aqz-KE-bpKQ')).toBe(
      'https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?autoplay=1',
    );
  });

  it('adds params and drops empty ones', () => {
    const url = new URL(
      embedUrl('aqz-KE-bpKQ', {
        rel: 0,
        start: 90,
        loop: true,
        mute: false,
        cc_load_policy: undefined,
      }),
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      autoplay: '1',
      rel: '0',
      start: '90',
      loop: '1',
    });
  });

  it('lets a param switch autoplay off', () => {
    expect(embedUrl('aqz-KE-bpKQ', { autoplay: 0 })).toContain('autoplay=0');
  });
});

describe('watchUrl', () => {
  it('links to youtube.com with an optional start', () => {
    expect(watchUrl('aqz-KE-bpKQ')).toBe('https://www.youtube.com/watch?v=aqz-KE-bpKQ');
    expect(watchUrl('aqz-KE-bpKQ', 90)).toBe('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=90s');
  });
});

describe('thumbnail sizing', () => {
  it('never upscales', () => {
    expect(usableWidths([480, 800, 1280], 1280)).toEqual([480, 800, 1280]);
    expect(usableWidths([480, 800, 1280], 640)).toEqual([480]);
    expect(usableWidths([480, 800, 1280], 405)).toEqual([405]);
  });

  it('parses aspect ratios', () => {
    expect(parseAspect(undefined)).toBeCloseTo(16 / 9);
    expect(parseAspect('9/16')).toBeCloseTo(9 / 16);
    expect(parseAspect('4:3')).toBeCloseTo(4 / 3);
    expect(parseAspect('1.5')).toBe(1.5);
    expect(parseAspect(2)).toBe(2);
    expect(parseAspect('wide')).toBeCloseTo(16 / 9);
    expect(parseAspect(0)).toBeCloseTo(16 / 9);
  });
});

describe('structured data', () => {
  it('builds a VideoObject with the required fields', () => {
    const data = videoObject({
      id: 'aqz-KE-bpKQ',
      name: 'Trailer',
      description: 'A trailer',
      thumbnailUrl: 'https://example.com/_astro/t.webp',
      uploadDate: '2026-11-07T10:00:00Z',
      durationSeconds: 95,
    });
    expect(data).toMatchObject({
      '@type': 'VideoObject',
      name: 'Trailer',
      thumbnailUrl: ['https://example.com/_astro/t.webp'],
      uploadDate: '2026-11-07T10:00:00Z',
      duration: 'PT1M35S',
      embedUrl: 'https://www.youtube.com/embed/aqz-KE-bpKQ',
    });
  });

  it('cannot break out of the script tag', () => {
    const json = jsonForScript({ name: '</script><script>alert(1)</script>' });
    expect(json).not.toContain('</script>');
    expect(JSON.parse(json).name).toBe('</script><script>alert(1)</script>');
  });
});
