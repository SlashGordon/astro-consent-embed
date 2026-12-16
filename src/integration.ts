import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { AstroIntegration } from 'astro';
import { API_KEY_SYMBOL } from './internal/metadata.js';
import {
  resolveOptions,
  type ConsentEmbedConfig,
  type ConsentEmbedUserOptions,
} from './options.js';

const VIRTUAL_ID = 'virtual:astro-consent-embed/config';
const RESOLVED_VIRTUAL_ID = '\0' + VIRTUAL_ID;

/**
 * Astro integration for `astro-consent-embed`.
 *
 * - exposes the resolved options to the components through
 *   `virtual:astro-consent-embed/config`
 * - allows `i.ytimg.com` for `astro:assets`, so Astro downloads the thumbnails
 *   at build time and serves them from your own domain
 * - keeps the package in Vite's pipeline, so the `.astro` sources compile
 *
 * @example
 * ```js
 * import { defineConfig } from 'astro/config';
 * import consentEmbed from 'astro-consent-embed';
 *
 * export default defineConfig({
 *   integrations: [consentEmbed({ locale: 'de', privacyUrl: '/datenschutz/#youtube' })],
 * });
 * ```
 */
export default function consentEmbed(userOptions: ConsentEmbedUserOptions = {}): AstroIntegration {
  const base = resolveOptions(userOptions);

  return {
    name: 'astro-consent-embed',
    hooks: {
      'astro:config:setup': ({ config, updateConfig, logger }) => {
        const root = fileURLToPath(config.root);
        const resolved: ConsentEmbedConfig = {
          ...base,
          cacheDir: resolve(root, base.cacheDir),
        };

        // The key stays out of the virtual module (and with it out of every bundle).
        // Prerendering runs in this process, so the metadata module finds it here.
        const apiKey = userOptions.youtube?.apiKey ?? process.env.YOUTUBE_API_KEY;
        if (apiKey) (globalThis as Record<symbol, unknown>)[API_KEY_SYMBOL] = apiKey;

        updateConfig({
          image: {
            remotePatterns: [{ protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**' }],
          },
          vite: {
            plugins: [
              {
                name: 'astro-consent-embed:virtual-config',
                enforce: 'pre',
                resolveId(id: string) {
                  return id === VIRTUAL_ID ? RESOLVED_VIRTUAL_ID : null;
                },
                load(id: string) {
                  return id === RESOLVED_VIRTUAL_ID
                    ? `export default ${JSON.stringify(resolved)};`
                    : null;
                },
              },
            ],
            ssr: { noExternal: ['astro-consent-embed'] },
            optimizeDeps: { exclude: ['astro-consent-embed'] },
          },
        });

        logger.info(
          `ready: YouTube metadata via ${apiKey ? 'Data API' : 'oEmbed (no API key)'}` +
            `${resolved.offline ? ', offline' : ''}, cache ${base.cacheDir}/`,
        );
      },
    },
  };
}
