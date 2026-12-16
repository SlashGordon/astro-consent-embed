/**
 * Browser side of `astro-consent-embed`.
 *
 * Nothing here talks to a provider until the visitor clicks: no preconnect, no
 * prefetch on hover, no thumbnail from i.ytimg.com. One delegated listener per
 * document handles every embed on the page, including pages swapped in by
 * Astro's view transitions.
 */

const GRANTED = 'granted';
const PLAYER_ALLOW =
  'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';

type State = 'idle' | 'consent' | 'playing';

function isGranted(key: string): boolean {
  try {
    return localStorage.getItem(key) === GRANTED;
  } catch {
    return false; // storage blocked: ask every time
  }
}

function setGranted(key: string): void {
  try {
    localStorage.setItem(key, GRANTED);
  } catch {
    /* storage blocked: consent holds for this click only */
  }
}

/**
 * Forget the remembered consent: for one provider (`<prefix>:<provider>`), or
 * for every provider when none is given.
 */
function revoke(prefix: string, provider?: string): void {
  try {
    if (provider) {
      localStorage.removeItem(`${prefix}:${provider}`);
      return;
    }
    const keys: string[] = [];
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key === prefix || key?.startsWith(`${prefix}:`)) keys.push(key);
    }
    keys.forEach((key) => localStorage.removeItem(key));
  } catch {
    /* nothing stored */
  }
}

function setState(root: HTMLElement, state: State): void {
  root.dataset.aceState = state;
}

function play(root: HTMLElement): void {
  const frame = root.querySelector<HTMLElement>('.ace__frame');
  const src = root.dataset.aceEmbed;
  if (!frame || !src) return;

  const iframe = document.createElement('iframe');
  iframe.className = 'ace__iframe';
  iframe.src = src;
  iframe.title = root.dataset.aceIframeTitle ?? 'Video';
  iframe.allow = PLAYER_ALLOW;
  iframe.allowFullscreen = true;
  // YouTube refuses to play embeds that send no referrer (error 153).
  iframe.referrerPolicy = 'strict-origin-when-cross-origin';

  frame.replaceChildren(iframe);
  setState(root, 'playing');
  iframe.focus();
}

function openConsent(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>('.ace__consent');
  if (!panel) {
    play(root);
    return;
  }
  panel.hidden = false;
  setState(root, 'consent');
  panel.querySelector<HTMLElement>('[data-ace-load]')?.focus();
}

function closeConsent(root: HTMLElement): void {
  const panel = root.querySelector<HTMLElement>('.ace__consent');
  if (panel) panel.hidden = true;
  setState(root, 'idle');
  root.querySelector<HTMLElement>('.ace__play')?.focus();
}

function consentKey(root: HTMLElement): string {
  return root.dataset.aceKey || `astro-consent-embed:${root.dataset.aceProvider ?? 'youtube'}`;
}

function onClick(event: MouseEvent): void {
  const target = event.target as Element | null;
  if (!target?.closest) return;

  const revokeButton = target.closest<HTMLElement>('[data-ace-revoke]');
  if (revokeButton) {
    revoke(
      revokeButton.dataset.aceRevoke || 'astro-consent-embed',
      revokeButton.dataset.aceProvider || undefined,
    );
    const status = revokeButton.parentElement?.querySelector<HTMLElement>('[data-ace-revoked]');
    if (status) status.textContent = status.dataset.aceRevoked ?? '';
    return;
  }

  const root = target.closest<HTMLElement>('[data-ace]');
  if (!root || root.dataset.aceState === 'playing') return;

  if (target.closest('.ace__play')) {
    // Let modified clicks open youtube.com in a new tab, like any link.
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)
      return;
    event.preventDefault();
    if (root.dataset.aceConsent !== 'true' || isGranted(consentKey(root))) play(root);
    else openConsent(root);
    return;
  }

  if (target.closest('[data-ace-load]')) {
    const remember = root.querySelector<HTMLInputElement>('.ace__remember input');
    if (remember?.checked) setGranted(consentKey(root));
    play(root);
    return;
  }

  if (target.closest('[data-ace-cancel]')) closeConsent(root);
}

function onKeydown(event: KeyboardEvent): void {
  if (event.key !== 'Escape') return;
  const root = (event.target as Element | null)?.closest?.<HTMLElement>('[data-ace]');
  if (root?.dataset.aceState === 'consent') closeConsent(root);
}

const FLAG = '__astroConsentEmbed';
const scope = window as unknown as Record<string, boolean>;
if (!scope[FLAG]) {
  scope[FLAG] = true;
  document.addEventListener('click', onClick);
  document.addEventListener('keydown', onKeydown);
}
