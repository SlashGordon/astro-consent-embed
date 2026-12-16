import { toIsoDuration } from './duration.js';

export type PlayerParams = Record<string, string | number | boolean | undefined>;

/**
 * Player URL on youtube-nocookie.com. `autoplay=1` because the visitor already
 * clicked play on the thumbnail; without it they would have to click twice.
 */
export function embedUrl(id: string, params: PlayerParams = {}): string {
  const search = new URLSearchParams();
  const merged: PlayerParams = { autoplay: 1, ...params };
  for (const [key, value] of Object.entries(merged)) {
    if (value === undefined || value === false) continue;
    search.set(key, value === true ? '1' : String(value));
  }
  const query = search.toString();
  return `https://www.youtube-nocookie.com/embed/${encodeURIComponent(id)}${query ? `?${query}` : ''}`;
}

/** Link to the video on youtube.com, for visitors who prefer to watch it there. */
export function watchUrl(id: string, start?: number): string {
  return `https://www.youtube.com/watch?v=${encodeURIComponent(id)}${start ? `&t=${start}s` : ''}`;
}

export interface VideoObjectInput {
  id: string;
  name: string;
  description: string;
  thumbnailUrl: string;
  uploadDate: string;
  durationSeconds?: number;
}

/**
 * schema.org VideoObject with the fields Google requires (name, thumbnailUrl,
 * uploadDate) and the ones it recommends that are known at build time.
 */
export function videoObject(input: VideoObjectInput): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'VideoObject',
    name: input.name,
    description: input.description,
    thumbnailUrl: [input.thumbnailUrl],
    uploadDate: input.uploadDate,
    ...(input.durationSeconds ? { duration: toIsoDuration(input.durationSeconds) } : {}),
    embedUrl: `https://www.youtube.com/embed/${input.id}`,
    url: watchUrl(input.id),
  };
}

/** JSON for an inline `<script type="application/ld+json">`, safe against `</script>`. */
export function jsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

/**
 * Widths for the srcset: the configured ones that the source can deliver
 * without upscaling, plus the source width itself when nothing else fits.
 */
export function usableWidths(widths: number[], sourceWidth: number): number[] {
  const fitting = widths.filter((w) => w <= sourceWidth);
  return fitting.length ? fitting : [sourceWidth];
}

/** `16/9`, `16:9`, `9 / 16`, `1.777` → width ÷ height. Falls back to 16:9. */
export function parseAspect(value: string | number | undefined): number {
  if (typeof value === 'number') return value > 0 ? value : 16 / 9;
  if (!value) return 16 / 9;
  const match = /^\s*(\d+(?:\.\d+)?)\s*(?:[/:x]\s*(\d+(?:\.\d+)?))?\s*$/.exec(value);
  if (!match) return 16 / 9;
  const ratio = match[2] ? Number(match[1]) / Number(match[2]) : Number(match[1]);
  return Number.isFinite(ratio) && ratio > 0 ? ratio : 16 / 9;
}
