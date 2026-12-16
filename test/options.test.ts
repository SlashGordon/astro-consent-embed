import { describe, expect, it } from 'vitest';
import { DEFAULT_TEXT, resolveOptions } from '../src/options.js';
import { fillTemplate, pickText } from '../src/internal/i18n.js';

describe('resolveOptions', () => {
  it('fills the defaults', () => {
    const config = resolveOptions({}, {});
    expect(config).toMatchObject({
      locale: 'en',
      cacheDir: '.cache/astro-consent-embed',
      refresh: false,
      widths: [480, 800, 1280],
      format: 'webp',
      consent: true,
      rememberConsent: true,
      youtube: { playerParams: { rel: 0 } },
      consentKey: 'astro-consent-embed',
    });
    expect(config.text).toEqual(DEFAULT_TEXT);
  });

  it('reads ASTRO_CONSENT_EMBED_REFRESH', () => {
    expect(resolveOptions({}, { ASTRO_CONSENT_EMBED_REFRESH: '1' }).refresh).toBe(true);
  });

  it('sorts and dedupes widths', () => {
    expect(resolveOptions({ widths: [800, 320, 800, -1] }, {}).widths).toEqual([320, 800]);
  });

  it('merges text overrides key by key', () => {
    const config = resolveOptions({ text: { loadLabel: { de: 'Abspielen' } } }, {});
    expect(config.text.loadLabel).toEqual({ de: 'Abspielen' });
    expect(config.text.cancelLabel).toEqual(DEFAULT_TEXT.cancelLabel);
  });

  it('never puts an API key into the serialisable config', () => {
    const config = resolveOptions({ youtube: { apiKey: 'secret-key' } }, {});
    expect(JSON.stringify(config)).not.toContain('secret-key');
  });
});

describe('texts', () => {
  it('has German and English defaults for every text', () => {
    for (const value of Object.values(DEFAULT_TEXT)) {
      expect(pickText(value, 'de-DE')).not.toBe(pickText(value, 'en'));
    }
  });

  it('names the provider through placeholders', () => {
    const values = { provider: 'YouTube', company: 'Google Ireland Limited' };
    expect(fillTemplate(pickText(DEFAULT_TEXT.consentTitle, 'de'), values)).toBe(
      'Video von YouTube laden?',
    );
    for (const value of Object.values(DEFAULT_TEXT)) {
      for (const text of Object.values(value as Record<string, string>)) {
        expect(text).not.toMatch(/YouTube|Google/);
      }
    }
  });

  it('fills placeholders', () => {
    expect(fillTemplate(pickText(DEFAULT_TEXT.playLabel, 'de'), { title: 'Trailer' })).toBe(
      'Video abspielen: Trailer',
    );
  });
});
