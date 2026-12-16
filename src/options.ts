import type { MaybeLocalized } from './internal/i18n.js';

export type { LocalizedText, MaybeLocalized } from './internal/i18n.js';

/**
 * Every visible string of the components. Besides the placeholders named per
 * text, all of them can use `{provider}` (e.g. "YouTube") and `{company}`
 * (e.g. "Google Ireland Limited").
 */
export interface TextOptions {
  /** Hidden label of the play button. `{title}` is the video title. */
  playLabel: MaybeLocalized;
  /** Heading of the consent panel. */
  consentTitle: MaybeLocalized;
  /**
   * Body of the consent panel, as HTML. `{privacyUrl}` is replaced with the
   * `privacyUrl` option. The default text adds its privacy link only when
   * `privacyUrl` is set.
   */
  consentText: MaybeLocalized;
  /** Button that loads the player. */
  loadLabel: MaybeLocalized;
  /** Button that closes the consent panel again. */
  cancelLabel: MaybeLocalized;
  /** Checkbox that skips the consent panel for this provider from now on. */
  rememberLabel: MaybeLocalized;
  /** Link to the video on the provider's site, offered as the alternative to the embed. */
  openLabel: MaybeLocalized;
  /** Small line on the thumbnail. An empty string hides it. */
  notice: MaybeLocalized;
  /** Used when neither the provider nor the `title` prop gives a title. */
  fallbackTitle: MaybeLocalized;
  /** `alt` of the thumbnail. `{title}` is the video title. An empty string marks it decorative. */
  posterAlt: MaybeLocalized;
  /** `title` of the player iframe. `{title}` is the video title. */
  iframeTitle: MaybeLocalized;
  /** Button of `<ConsentRevoke />`. */
  revokeLabel: MaybeLocalized;
  /** Status text after the revoke button was pressed. */
  revokedLabel: MaybeLocalized;
}

/** Settings that only concern YouTube. */
export interface YouTubeOptions {
  /**
   * YouTube Data API v3 key. Optional. With a key the build also gets the upload
   * date, duration and description (for the duration badge and VideoObject JSON-LD).
   * Without one it uses the keyless oEmbed endpoint (title and channel).
   * Default `process.env.YOUTUBE_API_KEY`.
   */
  apiKey?: string;
  /** Extra player parameters for every YouTube embed. Default `{ rel: 0 }`. */
  playerParams?: Record<string, string | number | boolean>;
}

export interface ConsentEmbedUserOptions {
  /** Default locale for the texts. A component can override it with `locale`. Default `'en'`. */
  locale?: string;
  /**
   * Folder for the fetched video data, relative to the project root. Every
   * provider writes one JSON file there (`youtube.json`). Commit the folder:
   * builds then need no network call for videos already in it.
   * Default `.cache/astro-consent-embed`.
   */
  cacheDir?: string;
  /**
   * Fetch videos again even when they are in the cache.
   * Default `true` when the environment variable `ASTRO_CONSENT_EMBED_REFRESH=1` is set.
   */
  refresh?: boolean;
  /** Never call a provider for metadata; use the cache and the props only. Default `false`. */
  offline?: boolean;
  /** Widths of the thumbnail in the `srcset`. Default `[480, 800, 1280]`. */
  widths?: number[];
  /** `sizes` of the thumbnail. Default `'(min-width: 800px) 800px, 100vw'`. */
  sizes?: string;
  /** Output format of the thumbnail. Default `'webp'`. */
  format?: 'webp' | 'avif' | 'jpeg' | 'png';
  /**
   * Show the consent panel before the player loads. With `false` the first click
   * loads the player; the notice on the thumbnail stays. Default `true`.
   */
  consent?: boolean;
  /** Offer the "always load" checkbox in the consent panel. Default `true`. */
  rememberConsent?: boolean;
  /**
   * Prefix of the `localStorage` keys for remembered consent. Each provider gets
   * its own key (`astro-consent-embed:youtube`), because consent for one provider
   * is no consent for another. Default `'astro-consent-embed'`.
   */
  consentKey?: string;
  /** URL of your privacy policy, used by the default consent text. */
  privacyUrl?: MaybeLocalized;
  /** Show the channel name on the thumbnail. Default `true`. */
  showChannel?: boolean;
  /** Show the duration badge (needs an API key or a `duration` prop). Default `true`. */
  showDuration?: boolean;
  /**
   * Emit VideoObject JSON-LD. Google requires an upload date, so the block only
   * appears when the date is known (from the Data API or the `uploadDate` prop)
   * and Astro's `site` is set. Default `true`.
   */
  structuredData?: boolean;
  /** YouTube settings. */
  youtube?: YouTubeOptions;
  /** Text overrides. Each value is a string or a per-locale dictionary. */
  text?: Partial<TextOptions>;
}

/** The resolved configuration the components read from the virtual module. */
export interface ConsentEmbedConfig {
  locale: string;
  /** Absolute path, resolved against the project root by the integration. */
  cacheDir: string;
  refresh: boolean;
  offline: boolean;
  widths: number[];
  sizes: string;
  format: 'webp' | 'avif' | 'jpeg' | 'png';
  consent: boolean;
  rememberConsent: boolean;
  consentKey: string;
  privacyUrl: MaybeLocalized | null;
  showChannel: boolean;
  showDuration: boolean;
  structuredData: boolean;
  /** Never holds the API key; that stays in the integration's process. */
  youtube: { playerParams: Record<string, string | number | boolean> };
  text: TextOptions;
}

const CONSENT_TEXT_EN =
  'The video loads from {provider}, a service of {company}. Your IP address and device information go to {company} and may also be processed outside the EU, for example in the USA. {provider} can also store data in your browser.';
const CONSENT_TEXT_DE =
  'Das Video wird von {provider} geladen, einem Dienst der {company}. Dabei gehen Ihre IP-Adresse und Geräteinformationen an {company} und können auch außerhalb der EU verarbeitet werden, etwa in den USA. {provider} kann außerdem Daten in Ihrem Browser speichern.';

export const DEFAULT_TEXT: TextOptions = {
  playLabel: { en: 'Play video: {title}', de: 'Video abspielen: {title}' },
  consentTitle: { en: 'Load video from {provider}?', de: 'Video von {provider} laden?' },
  consentText: { en: CONSENT_TEXT_EN, de: CONSENT_TEXT_DE },
  loadLabel: { en: 'Load video', de: 'Video laden' },
  cancelLabel: { en: 'Cancel', de: 'Abbrechen' },
  rememberLabel: {
    en: 'Always load {provider} videos on this website',
    de: '{provider}-Videos auf dieser Website immer laden',
  },
  openLabel: { en: 'Watch on {provider}', de: 'Auf {provider} ansehen' },
  notice: { en: 'Loads from {provider} after a click', de: 'Lädt erst nach Klick von {provider}' },
  fallbackTitle: { en: '{provider} video', de: '{provider}-Video' },
  posterAlt: { en: 'Thumbnail: {title}', de: 'Vorschaubild: {title}' },
  iframeTitle: { en: '{provider} video: {title}', de: '{provider}-Video: {title}' },
  revokeLabel: {
    en: 'Withdraw consent for embedded videos',
    de: 'Einwilligung für eingebettete Videos widerrufen',
  },
  revokedLabel: {
    en: 'Done. Embedded videos ask again before they load.',
    de: 'Erledigt. Eingebettete Videos fragen vor dem Laden wieder nach.',
  },
};

/** Sentence the default consent text gets when `privacyUrl` is set. */
export const PRIVACY_SENTENCE: Record<string, string> = {
  en: ' More in the <a href="{privacyUrl}">privacy policy</a>.',
  de: ' Mehr dazu in der <a href="{privacyUrl}">Datenschutzerklärung</a>.',
};

export const DEFAULT_CACHE_DIR = '.cache/astro-consent-embed';

function positiveWidths(widths: number[] | undefined): number[] {
  const list = (widths ?? [480, 800, 1280]).filter((w) => Number.isFinite(w) && w > 0);
  return [...new Set(list.map((w) => Math.round(w)))].sort((a, b) => a - b);
}

/**
 * Fill in the defaults. `cacheDir` stays relative here; the integration
 * resolves it against the project root.
 */
export function resolveOptions(
  user: ConsentEmbedUserOptions = {},
  env: Record<string, string | undefined> = process.env,
): ConsentEmbedConfig {
  const widths = positiveWidths(user.widths);
  return {
    locale: user.locale ?? 'en',
    cacheDir: user.cacheDir ?? DEFAULT_CACHE_DIR,
    refresh: user.refresh ?? env.ASTRO_CONSENT_EMBED_REFRESH === '1',
    offline: user.offline ?? false,
    widths: widths.length ? widths : [480, 800, 1280],
    sizes: user.sizes ?? '(min-width: 800px) 800px, 100vw',
    format: user.format ?? 'webp',
    consent: user.consent ?? true,
    rememberConsent: user.rememberConsent ?? true,
    consentKey: user.consentKey ?? 'astro-consent-embed',
    privacyUrl: user.privacyUrl ?? null,
    showChannel: user.showChannel ?? true,
    showDuration: user.showDuration ?? true,
    structuredData: user.structuredData ?? true,
    youtube: { playerParams: user.youtube?.playerParams ?? { rel: 0 } },
    text: { ...DEFAULT_TEXT, ...user.text },
  };
}
