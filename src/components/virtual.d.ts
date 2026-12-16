/**
 * Types for the module the `astro-consent-embed` integration injects at build time.
 *
 * Consumers only need this when importing the components from `.ts`/`.tsx`:
 *
 * ```ts
 * /// <reference types="astro-consent-embed/components/virtual.d.ts" />
 * ```
 */
declare module 'virtual:astro-consent-embed/config' {
  const config: import('../options.js').ConsentEmbedConfig;
  export default config;
}
