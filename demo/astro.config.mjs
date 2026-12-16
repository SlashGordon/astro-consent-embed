import { defineConfig } from 'astro/config';
import consentEmbed from 'astro-consent-embed';

// https://astro.build/config
export default defineConfig({
  // `site` lets the component emit absolute thumbnail URLs in its VideoObject JSON-LD.
  site: 'https://astro-consent-embed.example',
  integrations: [
    consentEmbed({
      locale: 'en',
      privacyUrl: '/privacy/#youtube',
    }),
  ],
});
