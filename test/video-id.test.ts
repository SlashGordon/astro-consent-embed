import { describe, expect, it } from 'vitest';
import { parseStartTime, parseTimeValue, parseVideoId } from '../src/internal/video-id.js';

describe('parseVideoId', () => {
  it.each([
    ['aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
    ['https://www.youtube.com/watch?v=aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
    ['https://www.youtube.com/watch?feature=share&v=aqz-KE-bpKQ&t=90', 'aqz-KE-bpKQ'],
    ['https://youtu.be/aqz-KE-bpKQ?si=abc', 'aqz-KE-bpKQ'],
    ['youtu.be/aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
    ['https://m.youtube.com/watch?v=aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
    ['https://www.youtube.com/shorts/aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
    ['https://www.youtube.com/embed/aqz-KE-bpKQ?start=4', 'aqz-KE-bpKQ'],
    ['https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
    ['https://www.youtube.com/live/aqz-KE-bpKQ', 'aqz-KE-bpKQ'],
  ])('%s', (input, id) => {
    expect(parseVideoId(input)).toBe(id);
  });

  it.each([
    'too-short',
    'https://vimeo.com/aqz-KE-bpKQ',
    'https://www.youtube.com/channel/UCSMOQeBJ2RAnuFungnQOxLg',
    'https://www.youtube.com/watch?v=bad',
    'https://evil.example/watch?v=aqz-KE-bpKQ',
    '',
  ])('rejects %s', (input) => {
    expect(parseVideoId(input)).toBeNull();
  });
});

describe('start time', () => {
  it('reads t= and start= from URLs', () => {
    expect(parseStartTime('https://youtu.be/aqz-KE-bpKQ?t=90')).toBe(90);
    expect(parseStartTime('https://www.youtube.com/watch?v=aqz-KE-bpKQ&t=1m30s')).toBe(90);
    expect(parseStartTime('https://www.youtube.com/embed/aqz-KE-bpKQ?start=12')).toBe(12);
    expect(parseStartTime('aqz-KE-bpKQ')).toBeUndefined();
  });

  it('parses props', () => {
    expect(parseTimeValue(42)).toBe(42);
    expect(parseTimeValue('1h2m3s')).toBe(3723);
    expect(parseTimeValue('45s')).toBe(45);
    expect(parseTimeValue('nonsense')).toBeUndefined();
    expect(parseTimeValue(-1)).toBeUndefined();
  });
});
