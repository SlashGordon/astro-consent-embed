/**
 * ISO 8601 durations as the YouTube Data API returns them (`PT1H2M3S`, `PT45S`,
 * `P1DT2H`) → seconds. Returns `undefined` for anything else.
 */
export function parseIsoDuration(value: string | null | undefined): number | undefined {
  if (!value) return undefined;
  const match = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+(?:\.\d+)?)S)?)?$/.exec(
    value.trim(),
  );
  if (!match || match.slice(1).every((part) => part === undefined)) return undefined;
  const [, d, h, m, s] = match;
  return (
    Number(d ?? 0) * 86400 +
    Number(h ?? 0) * 3600 +
    Number(m ?? 0) * 60 +
    Math.floor(Number(s ?? 0))
  );
}

/** Seconds → `4:05` or `1:02:03`, the way YouTube labels its thumbnails. */
export function formatDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Seconds → ISO 8601 (`PT1M5S`) for JSON-LD. */
export function toIsoDuration(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return `PT${h ? `${h}H` : ''}${m ? `${m}M` : ''}${s || (!h && !m) ? `${s}S` : ''}`;
}

/** A `duration` prop: seconds, an ISO 8601 duration or a clock label (`4:05`, `1:02:03`). */
export function parseDurationInput(value: number | string | null | undefined): number | undefined {
  if (value == null) return undefined;
  if (typeof value === 'number')
    return Number.isFinite(value) && value > 0 ? Math.floor(value) : undefined;
  const text = value.trim();
  if (/^\d+$/.test(text)) return Number(text) || undefined;
  if (/^\d+(?::\d{1,2}){1,2}$/.test(text)) {
    return text.split(':').reduce((total, part) => total * 60 + Number(part), 0) || undefined;
  }
  return parseIsoDuration(text) || undefined;
}
