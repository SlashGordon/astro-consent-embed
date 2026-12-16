/**
 * What the components need to know about a provider. Every provider gets its
 * own consent key and its own cache file.
 */
export interface Provider {
  /** Used in the consent key (`<prefix>:<id>`) and the cache file name. */
  id: string;
  /** Shown to visitors as `{provider}`. */
  name: string;
  /** Who receives the data, shown as `{company}`. */
  company: string;
}

export const YOUTUBE: Provider = {
  id: 'youtube',
  name: 'YouTube',
  company: 'Google Ireland Limited',
};

/** The `localStorage` key that remembers consent for one provider. */
export const consentStorageKey = (prefix: string, provider: Provider): string =>
  `${prefix}:${provider.id}`;
