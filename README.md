# astro-consent-embed

Consent-first embeds for Astro. Nothing loads from the provider until the visitor clicks play and agrees. Version 0.1 supports YouTube.

The page shows the video's thumbnail, title, channel and (with an API key) duration. All of it is fetched while the site builds, and the thumbnail is served from your own domain as a responsive WebP. A click opens a consent panel; only after "Load video" does the browser contact `youtube-nocookie.com`.

```astro
---
import { YouTube } from 'astro-consent-embed/components';
---

<YouTube id="https://www.youtube.com/watch?v=aqz-KE-bpKQ" />
```

I built it for the game trailers on [slashgordon.link](https://www.slashgordon.link/) and the explainer videos of [FusePlan](https://www.fuseplan.app/) and [PatioPlanner](https://www.patioplanner.app/). Those sites keep third-party requests behind a consent click, so a regular YouTube embed was not an option.

## Why not astro-embed or lite-youtube

`@astro-community/astro-embed-youtube` and `lite-youtube-embed` make embeds fast, but they still contact Google before the visitor decides anything:

- the thumbnail is an `i.ytimg.com` URL in an inline `background-image`, so every page view sends the visitor's IP address to Google
- hovering or focusing the embed adds `preconnect` links to `youtube-nocookie.com`, `google.com`, `googleads.g.doubleclick.net` and `static.doubleclick.net`
- the first click loads the player without telling the visitor what happens to their data

This package does none of that. Its browser check (`npm run check:privacy`) loads the demo, hovers, focuses and clicks, and fails on any request to another host before consent.

## Install

```sh
npm install astro-consent-embed
```

```js
// astro.config.mjs
import { defineConfig } from 'astro/config';
import consentEmbed from 'astro-consent-embed';

export default defineConfig({
  site: 'https://example.com', // needed for the VideoObject JSON-LD
  integrations: [
    consentEmbed({
      locale: 'de',
      privacyUrl: { de: '/datenschutz/#youtube', en: '/en/privacy/#youtube' },
    }),
  ],
});
```

Astro needs `sharp` for the thumbnails, as for any `astro:assets` image.

### Content Security Policy

Thumbnails come from your own domain, so `img-src 'self'` is enough. The player is an iframe, so allow it:

```
frame-src https://www.youtube-nocookie.com
```

## How the thumbnail is made at build time

1. The component reads the video from the cache file (`.cache/astro-consent-embed/youtube.json`). If the video is not in it, the build asks YouTube's oEmbed endpoint for the title and channel, then checks with `HEAD` requests which thumbnail exists: `maxresdefault.jpg` (1280×720), `sddefault.jpg` or `hqdefault.jpg`. The result goes into the cache file.
2. The integration adds `i.ytimg.com/vi/**` to Astro's `image.remotePatterns`. The component calls `getImage()` with the thumbnail URL, so Astro downloads it during the build, crops it to the facade's aspect ratio with Sharp and writes WebP files in several widths to `/_astro/`. The 4:3 thumbnails YouTube makes for 16:9 videos lose their black bars in this crop.
3. The HTML gets a normal `<img srcset>` pointing at those files. The YouTube URLs only appear in a link and in a `data-` attribute.

Commit the `.cache/astro-consent-embed/` folder. Builds then make no metadata requests for videos already in it, and titles stay stable. Astro keeps the downloaded thumbnails in `node_modules/.astro/assets`; cache that folder in CI to skip the downloads as well.

`ASTRO_CONSENT_EMBED_REFRESH=1 astro build` fetches every video again, for example after you changed a title on YouTube.

### Optional: YouTube Data API key

oEmbed has no upload date and no duration. With a [YouTube Data API v3 key](https://developers.google.com/youtube/v3/getting-started) in `YOUTUBE_API_KEY` (or the `youtube.apiKey` option), the build also gets upload date, duration and description. The facade then shows a duration badge, and the page gets VideoObject JSON-LD for Google's video results. The key is only used at build time. It never goes into the cache file, the virtual config module or any bundle.

Without a key you can pass `duration` and `uploadDate` as props.

## Component props

| Prop                                            | Type                                          | Default           | What it does                                                                 |
| ----------------------------------------------- | --------------------------------------------- | ----------------- | ---------------------------------------------------------------------------- |
| `id`                                            | `string`                                      | required          | Video id or URL (watch, youtu.be, shorts, embed, live). A `t=` sets `start`. |
| `title`                                         | `string`                                      | from YouTube      | Overrides the fetched title.                                                 |
| `poster`                                        | imported image                                | YouTube thumbnail | Your own thumbnail, e.g. `import poster from '../assets/trailer.jpg'`.       |
| `aspect`                                        | `string \| number`                            | `16/9`            | Aspect ratio of facade and player. Use `9/16` for Shorts.                    |
| `start`                                         | `number \| string`                            | from the URL      | Start time in seconds or as `1m30s`.                                         |
| `duration`                                      | `number \| string`                            | from the API      | Badge without an API key: seconds, `4:05` or `PT4M5S`.                       |
| `uploadDate`                                    | `string`                                      | from the API      | ISO date for the JSON-LD without an API key.                                 |
| `description`                                   | `string`                                      | API, else title   | Description in the JSON-LD.                                                  |
| `params`                                        | `Record<string, string \| number \| boolean>` | `{}`              | Extra player parameters, merged over `youtube.playerParams`.                 |
| `locale`                                        | `string`                                      | option `locale`   | Language of the texts.                                                       |
| `consent`                                       | `boolean`                                     | option `consent`  | `false` loads the player on the first click.                                 |
| `priority`                                      | `boolean`                                     | `false`           | Loads the thumbnail eagerly with high priority (video above the fold).       |
| `widths`, `sizes`                               | `number[]`, `string`                          | options           | Responsive image settings for this video.                                    |
| `showChannel`, `showDuration`, `structuredData` | `boolean`                                     | options           | Per-video switches.                                                          |
| `class`                                         | `string`                                      |                   | Extra class on the `<figure>`.                                               |

## Integration options

| Option                 | Default                               | What it does                                                                 |
| ---------------------- | ------------------------------------- | ---------------------------------------------------------------------------- |
| `locale`               | `'en'`                                | Default language. German and English texts are built in.                     |
| `privacyUrl`           | none                                  | Link in the default consent text. String or per-locale map.                  |
| `cacheDir`             | `.cache/astro-consent-embed`          | Metadata cache, one JSON file per provider, relative to the project root.    |
| `refresh`              | `ASTRO_CONSENT_EMBED_REFRESH === '1'` | Fetch cached videos again.                                                   |
| `offline`              | `false`                               | Never call a provider for metadata; use the cache and props only.            |
| `widths`               | `[480, 800, 1280]`                    | Thumbnail widths. Widths larger than the source are dropped.                 |
| `sizes`                | `'(min-width: 800px) 800px, 100vw'`   | `sizes` of the thumbnail.                                                    |
| `format`               | `'webp'`                              | `'webp'`, `'avif'`, `'jpeg'` or `'png'`.                                     |
| `consent`              | `true`                                | Show the consent panel before the player loads.                              |
| `rememberConsent`      | `true`                                | Offer the "always load" checkbox (unticked by default).                      |
| `consentKey`           | `'astro-consent-embed'`               | Prefix of the `localStorage` keys; each provider gets `<prefix>:<provider>`. |
| `showChannel`          | `true`                                | Channel name under the title.                                                |
| `showDuration`         | `true`                                | Duration badge, when the duration is known.                                  |
| `structuredData`       | `true`                                | VideoObject JSON-LD, when upload date and `site` are known.                  |
| `youtube.apiKey`       | `process.env.YOUTUBE_API_KEY`         | Optional Data API key.                                                       |
| `youtube.playerParams` | `{ rel: 0 }`                          | Player parameters for every YouTube video.                                   |
| `text`                 | built-in `de` and `en`                | Overrides for every visible text, see `TextOptions` in `src/options.ts`.     |

Every text can be a string or a per-locale map. `{provider}` and `{company}` are replaced with the provider's name and the company behind it (YouTube, Google Ireland Limited):

```js
consentEmbed({
  text: {
    consentTitle: { de: 'Trailer von {provider} laden?', en: 'Load the trailer from {provider}?' },
    consentText: {
      de: 'Der Trailer liegt auf {provider} ({company}). <a href="{privacyUrl}">Datenschutz</a>',
    },
  },
});
```

## Consent and how to withdraw it

- First click on the thumbnail: the consent panel explains that the video comes from Google, that the IP address and device data go there (also to the USA) and that YouTube can store data in the browser. It links to your privacy policy and offers "Watch on YouTube" as an alternative.
- "Load video" loads the player from `youtube-nocookie.com` with autoplay, so the visitor does not have to click twice.
- If the visitor ticks "Always load YouTube videos on this website", the choice is stored in `localStorage` under `astro-consent-embed:youtube` and later YouTube videos start on the first click. The consent covers this one provider only. Nothing loads automatically on page load, even then.
- `Escape` or "Cancel" closes the panel. Ctrl/Cmd-click on the thumbnail opens the video on youtube.com.

Put the revoke button on your privacy page, so withdrawing consent is as easy as giving it. It removes the remembered consent of every provider; `provider="youtube"` limits it to one.

```astro
---
import { ConsentRevoke } from 'astro-consent-embed/components';
---

<h2 id="youtube">YouTube</h2>
<p>…</p>
<ConsentRevoke />
```

`youtube-nocookie.com` is not cookie-free: once the player loads, YouTube can store data in the browser and Google receives the IP address. That is why the consent panel exists. Your privacy policy still needs a section on YouTube embeds; this package does not replace legal advice.

## Styling

The styles are self-contained (`.ace-*` classes) and themed with custom properties:

```css
.ace {
  --ace-accent: #22c55e; /* primary button and checkbox */
  --ace-accent-fg: #fff;
  --ace-radius: 6px;
  --ace-panel-bg: rgb(15 23 42 / 0.95);
  --ace-portrait-max-width: 320px; /* width cap for aspect="9/16" */
}
```

On narrow screens the consent panel lets the box grow taller than 16:9, so the text never gets cut off.

## Requirements and limits

- Providers: YouTube.
- Astro 7 or newer. Pages with videos must be prerendered (the default static output); metadata and thumbnails are fetched in Node during the build.
- Private videos, deleted videos and videos with embedding turned off produce a build warning. The facade then renders with the props alone.
- Shorts: use `aspect="9/16"`. The facade crops the middle of YouTube's thumbnail to that ratio; pass a `poster` if the crop does not fit.

## Development

```sh
npm install
npm test               # unit tests
npm run typecheck
npm run demo           # demo site on http://127.0.0.1:4321
npm run demo:build
npm run check:privacy  # browser check of demo/dist (Playwright)
```

## License

[MIT](./LICENSE) © [SlashGordon](https://www.slashgordon.link).
