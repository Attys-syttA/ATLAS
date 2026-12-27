// Localhost fallback entry: the token arrives in the URL fragment (never sent
// to the server as part of the URL), is kept in session storage for reloads,
// and is removed from the address bar.
import { mountPanel } from './panel.mjs';
import { createLocalSessionFlows } from './local-sessions.mjs';

class RequestError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

function httpTransport(token, locale) {
  async function call(method, url, body) {
    if (!token) throw new RequestError('no_token', t('Reopen the panel from the shortcut or the full URL printed in the terminal.',
      'Nyisd meg újra a panelt a parancsikonnal vagy a terminálban megadott teljes címmel.'));
    const response = await fetch(url, {
      method,
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
      credentials: 'omit',
    });
    const payload = await response.json().catch(() => null);
    if (!response.ok || payload?.ok === false) {
      throw new RequestError(payload?.error ?? `http_${response.status}`,
        payload?.message ?? t(`Request failed (${response.status}).`, `Sikertelen kérés (${response.status}).`));
    }
    return payload;
  }

  const imageUrls = new Map();
  const t = (en, hu) => document.documentElement.lang === 'hu' ? hu : en;
  return {
    kind: 'http',
    locale,
    version: document.querySelector('meta[name="coc-panel-version"]')?.content,
    pollMs: 2500,
    banner: '/assets/icon.svg',
    local: createLocalSessionFlows((operation, body) => call('POST', operation === 'edit' ? '/api/display/edit' : '/api/sessions/' + operation, body), t),
    state: () => call('GET', '/api/state'),
    savePreference: (set) => call('POST', '/api/display/preferences', set),
    async artifact(reviewId, side, hash) {
      const key = `${reviewId}|${side}|${hash}`;
      if (imageUrls.has(key)) return imageUrls.get(key);
      const pinned = /^[0-9a-f]{64}$/.test(hash ?? '') ? `&sha256=${hash}` : '';
      const response = await fetch(`/api/artifact?review=${encodeURIComponent(reviewId)}&side=${encodeURIComponent(side)}${pinned}`, {
        headers: { Authorization: `Bearer ${token}` }, cache: 'no-store', credentials: 'omit',
      });
      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new RequestError(payload?.error ?? 'artifact_failed',
          payload?.message ?? t('The image could not be loaded.', 'A kép betöltése sikertelen.'));
      }
      const url = URL.createObjectURL(await response.blob());
      imageUrls.set(key, url);
      return url;
    },
    decide: (body) => call('POST', '/api/review/decide', body),
    launchPreview: (profileId) => call('GET', `/api/launch-preview?profile=${encodeURIComponent(profileId)}`),
    launch: (body) => call('POST', '/api/launch', body),
    cancel: (body) => call('POST', '/api/cancel', body),
    resumePreview: (runId) => call('GET', `/api/resume-preview?run=${encodeURIComponent(runId)}`),
    resume: (body) => call('POST', '/api/resume', body),
    demoRevise: (body) => call('POST', '/api/demo/revise', body),
  };
}

// ATLAS owns navigation, appearance, polling and the in-memory credential.
export function atlasControls(root, token, changed) {
  const transport = httpTransport(token, document.documentElement.lang);
  const panel = mountPanel(root, { ...transport, atlas: { changed } });
  return {
    display: panel.displayAtlas,
    hasDraft: panel.hasDraft,
    refresh: panel.refresh,
    connect: trigger => transport.local.connect(trigger, changed),
  };
}

if (!document.documentElement.hasAttribute('data-registered')) {
  const fragment = new URLSearchParams(location.hash.slice(1));
  let token = fragment.get('token') ?? sessionStorage.getItem('crack-panel-token');
  if (fragment.has('token') || fragment.has('connect')) {
    history.replaceState(null, '', location.pathname);
  }
  const ticket = fragment.get('connect');
  if (ticket) {
    try {
      const response = await fetch('/api/launcher/redeem', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        cache: 'no-store', credentials: 'omit', body: JSON.stringify({ ticket }),
      });
      if (response.ok) token = (await response.json()).token;
    } catch { /* The disconnected view can guide the user to reopen the launcher. */ }
  }
  if (token) sessionStorage.setItem('crack-panel-token', token);
  const locale = ['en', 'hu'].includes(fragment.get('lang')) ? fragment.get('lang')
    : /^hu(?:-|$)/i.test(navigator.language ?? '') ? 'hu' : 'en';
  mountPanel(document.getElementById('app'), httpTransport(token, locale)).start();
}
