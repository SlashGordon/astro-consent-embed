/** A YouTube video id: 11 characters from the URL-safe base64 alphabet. */
const ID = /^[A-Za-z0-9_-]{11}$/;

const HOSTS = new Set([
  'youtube.com',
  'www.youtube.com',
  'm.youtube.com',
  'music.youtube.com',
  'youtube-nocookie.com',
  'www.youtube-nocookie.com',
  'youtu.be',
]);

/**
 * Accept a bare id or any common YouTube URL (watch, youtu.be, shorts, embed,
 * live, nocookie) and return the 11-character id, or `null`.
 */
export function parseVideoId(input: string): string | null {
  const value = input.trim();
  if (ID.test(value)) return value;

  let url: URL;
  try {
    url = new URL(value.startsWith('http') ? value : `https://${value}`);
  } catch {
    return null;
  }
  if (!HOSTS.has(url.hostname.toLowerCase())) return null;

  const segments = url.pathname.split('/').filter(Boolean);
  let candidate: string | null | undefined;
  if (url.hostname.toLowerCase() === 'youtu.be') {
    candidate = segments[0];
  } else if (segments[0] === 'watch') {
    candidate = url.searchParams.get('v');
  } else if (['shorts', 'embed', 'live', 'v', 'e'].includes(segments[0] ?? '')) {
    candidate = segments[1];
  }
  return candidate && ID.test(candidate) ? candidate : null;
}

/**
 * Read a start time from a URL (`t=90`, `t=1m30s`, `start=90`) in seconds.
 * Returns `undefined` when there is none.
 */
export function parseStartTime(input: string): number | undefined {
  let url: URL;
  try {
    url = new URL(input.startsWith('http') ? input : `https://${input}`);
  } catch {
    return undefined;
  }
  const raw = url.searchParams.get('t') ?? url.searchParams.get('start');
  if (!raw) return undefined;
  return parseTimeValue(raw);
}

/** `90`, `90s`, `1m30s`, `1h2m3s` → seconds. */
export function parseTimeValue(raw: string | number): number | undefined {
  if (typeof raw === 'number')
    return Number.isFinite(raw) && raw >= 0 ? Math.floor(raw) : undefined;
  const text = raw.trim();
  if (/^\d+$/.test(text)) return Number(text);
  const match = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/.exec(text);
  if (!match || (!match[1] && !match[2] && !match[3])) return undefined;
  return Number(match[1] ?? 0) * 3600 + Number(match[2] ?? 0) * 60 + Number(match[3] ?? 0);
}
