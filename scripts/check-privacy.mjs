#!/usr/bin/env node
/**
 * Browser check of the built demo (demo/dist): nothing leaves the site before
 * the visitor agrees, and the player loads after.
 *
 *   npm run demo:build && npm run check:privacy
 *
 * Every request to another host is recorded and aborted, so the check itself
 * never talks to YouTube. Set CHROME to a Chromium binary when Playwright's own
 * download does not match its version. SCREENSHOTS=<dir> saves screenshots.
 */
import { createServer } from 'node:http';
import { readFile, stat, mkdir } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = fileURLToPath(new URL('../demo/dist/', import.meta.url));
const types = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
};

const server = createServer(async (req, res) => {
  try {
    let path = normalize(decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (path.endsWith('/')) path += 'index.html';
    let file = join(root, path);
    if ((await stat(file).catch(() => null))?.isDirectory()) file = join(file, 'index.html');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const base = `http://127.0.0.1:${server.address().port}`;

const browser = await chromium.launch(
  process.env.CHROME ? { executablePath: process.env.CHROME } : {},
);
const context = await browser.newContext({ viewport: { width: 1100, height: 900 } });
const foreign = [];
await context.route('**/*', (route) => {
  const url = route.request().url();
  if (url.startsWith(base) || url.startsWith('data:')) return route.continue();
  foreign.push(url);
  return route.abort();
});

const shots = process.env.SCREENSHOTS;
if (shots) await mkdir(shots, { recursive: true });
const snap = async (page, name) => {
  if (shots) await page.screenshot({ path: join(shots, `${name}.png`), fullPage: false });
};

let failures = 0;
const check = (ok, label) => {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${label}`);
  if (!ok) failures += 1;
};
const foreignSince = (mark) => foreign.slice(mark);

const page = await context.newPage();
await page.goto(`${base}/`, { waitUntil: 'networkidle' });
const first = page.locator('[data-ace]').first();
await first.scrollIntoViewIfNeeded();
await page.waitForFunction(() =>
  [...document.querySelectorAll('.ace__poster')].every((img) => img.complete),
);
check(foreign.length === 0, `page load: no request to another host (${foreign.length})`);
check(
  (await page.locator('img.ace__poster').first().getAttribute('src'))?.startsWith('/_astro/'),
  'thumbnail is served from the site (/_astro/)',
);
check(
  (await page
    .locator('img.ace__poster')
    .evaluateAll((imgs) => imgs.every((i) => i.naturalWidth > 0))) === true,
  'all thumbnails decoded',
);
await snap(page, '1-facade');
await page.locator('.grid').scrollIntoViewIfNeeded();
await snap(page, '1b-grid');
await page.evaluate(() => window.scrollTo(0, 0));

let mark = foreign.length;
await first.locator('.ace__play').hover();
await first.locator('.ace__play').focus();
await page.waitForTimeout(300);
check(foreignSince(mark).length === 0, 'hover and focus: no preconnect, no request');

await first.locator('.ace__play').click();
check(await first.locator('.ace__consent').isVisible(), 'first click opens the consent panel');
check(foreignSince(mark).length === 0, 'consent panel open: still no request');
check((await first.locator('iframe').count()) === 0, 'no iframe before consent');
await snap(page, '2-consent');

await page.keyboard.press('Escape');
check(await first.locator('.ace__consent').isHidden(), 'Escape closes the panel');

await first.locator('.ace__play').click();
await first.locator('[data-ace-load]').click();
const src = await first.locator('iframe').getAttribute('src');
check(
  src?.startsWith('https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?autoplay=1'),
  `player after consent: ${src}`,
);
check(
  (await first.locator('iframe').getAttribute('referrerpolicy')) ===
    'strict-origin-when-cross-origin',
  'iframe sends a referrer (YouTube needs it)',
);
check(
  foreignSince(mark).some((url) => url.includes('youtube-nocookie.com')),
  'the player request goes out only now',
);

// Without "remember": the next video still asks.
const second = page.locator('[data-ace]').nth(1);
await second.locator('.ace__play').click();
check(
  await second.locator('.ace__consent').isVisible(),
  'without "always load" the next video asks again',
);

// With "remember": a fresh page plays at once.
await second.locator('.ace__remember input').check();
await second.locator('[data-ace-load]').click();
await page.reload({ waitUntil: 'networkidle' });
await page.locator('[data-ace]').first().locator('.ace__play').click();
check(
  (await page.locator('[data-ace]').first().locator('iframe').count()) === 1,
  'after "always load" the player starts on the first click',
);

// consent={false}: first click plays.
await page.reload({ waitUntil: 'networkidle' });
await page.evaluate(() => localStorage.clear());
const noConsent = page.locator('[data-ace][data-ace-consent="false"]');
await noConsent.locator('.ace__play').click();
check(
  (await noConsent.locator('iframe').count()) === 1,
  'consent={false} plays on the first click',
);

// Revoke on the privacy page.
await page.goto(`${base}/`, { waitUntil: 'networkidle' });
await page.evaluate(() => {
  localStorage.setItem('astro-consent-embed:youtube', 'granted');
  localStorage.setItem('astro-consent-embed:vimeo', 'granted');
  localStorage.setItem('unrelated', 'kept');
});
await page.goto(`${base}/privacy/`, { waitUntil: 'networkidle' });
await page.locator('[data-ace-revoke]').click();
check(
  (await page.evaluate(
    () =>
      ['astro-consent-embed:youtube', 'astro-consent-embed:vimeo'].every(
        (k) => localStorage.getItem(k) === null,
      ) && localStorage.getItem('unrelated') === 'kept',
  )) === true,
  'revoke button removes the consent of every provider and nothing else',
);
check(
  (await page.locator('.ace-revoke__status').textContent())?.length > 0,
  'revoke shows a status',
);

// German page and a phone-sized panel.
const phone = await browser.newContext({ viewport: { width: 360, height: 740 }, locale: 'de-DE' });
await phone.route('**/*', (route) =>
  route.request().url().startsWith(base) ? route.continue() : route.abort(),
);
const mobile = await phone.newPage();
await mobile.goto(`${base}/de/`, { waitUntil: 'networkidle' });
const de = mobile.locator('[data-ace]').first();
check(
  (await de.locator('.ace__notice').textContent()) === 'Lädt erst nach Klick von YouTube',
  'German texts',
);
await de.locator('.ace__play').click();
const fits = await de.evaluate((el) => {
  const panel = el.querySelector('.ace__consent');
  return panel.scrollHeight <= panel.clientHeight + 1;
});
check(fits, 'consent panel fits on a 360 px phone (the box grows)');
await snap(mobile, '3-phone-consent');

await browser.close();
server.close();
console.log(failures ? `\n${failures} check(s) failed` : '\nall checks passed');
process.exit(failures ? 1 : 0);
