import { createInterface } from 'node:readline';
import http from 'node:http';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { spawn } from 'node:child_process';
import { gate } from '../src/http.mjs';

const assets = new Map([
  ['/', 'text/html'], ['/szotar.mjs', 'text/javascript'], ['/panel.css', 'text/css'], ['/sugo.css', 'text/css'], ['/sugo.mjs', 'text/javascript'], ['/sugo.md', 'text/markdown'], ['/sugo.en.md', 'text/markdown'], ['/sugo-kepek.json', 'application/json'], ['/app.mjs', 'text/javascript'],
  ['/view.mjs', 'text/javascript'], ['/valaszto.mjs', 'text/javascript'], ['/mail.mjs', 'text/javascript'], ['/cseveges.mjs', 'text/javascript'],
  ['/allapot.mjs', 'text/javascript'], ['/csatolas.mjs', 'text/javascript'], ['/szal-ablak.mjs', 'text/javascript'], ['/munka-lap.mjs', 'text/javascript'], ['/attekintes.mjs', 'text/javascript'], ['/mappa-ablak.mjs', 'text/javascript'], ['/tagok-lap.mjs', 'text/javascript'], ['/helyi-lap.mjs', 'text/javascript'], ['/inditas-lap.mjs', 'text/javascript'], ['/jogok-lap.mjs', 'text/javascript'], ['/level.mjs', 'text/javascript'], ['/codex.svg', 'image/svg+xml'],
  ['/claude.svg', 'image/svg+xml'], ['/antigravity.svg', 'image/svg+xml']
]);
for (const name of fs.readdirSync(new URL('./ikonok/', import.meta.url))) if (/^[a-z-]+\.svg$/.test(name)) assets.set('/ikonok/' + name, 'image/svg+xml');
for (const name of fs.readdirSync(new URL('./hatterek/', import.meta.url))) if (/^[a-z]+-[ab]\.webp$/.test(name)) assets.set('/hatterek/' + name, 'image/webp');
for (const name of fs.readdirSync(new URL('./sugo-kepek/', import.meta.url))) if (/^[a-z-]+\.(?:hu|en)\.webp$/.test(name)) assets.set('/sugo-kepek/' + name, 'image/webp');
export const publicFiles = () => [...assets.keys()].map(url => url === '/' ? 'index.html' : url.slice(1));

// The local launch list is never served or packaged for the public preview.
export function previewHTML(html) {
  const clean = html.replace(/<template id="local-launch-profile">[^<]*<\/template>\s*/, '');
  if (clean.includes('local-launch-profile')) throw Error('Invalid launcher profile');
  return clean.replace(/<small>(\d+\.\d+\.\d+)-dev<\/small>/, '<small>$1 · Preview</small>');
}

const headers = {
  'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer', 'X-Frame-Options': 'DENY',
  'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Resource-Policy': 'same-origin',
  'Content-Security-Policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"
};

// Only the selected backend receives authenticated API requests. Static files use an exact allowlist.
export const chatPath = url => /^\/api\/(?:chatgpt|openai|codex|szal)\//.test(url);
export async function serve(port, handle, preview = false, controls = null, chat = {}) {
  const token = crypto.randomBytes(32).toString('hex');
  // Only short-lived, single-use tickets reach OS browser launchers.
  let pending;
  function launchURL() {
    pending = { value: crypto.randomBytes(32).toString('hex'), expires: Date.now() + 30000 };
    return origin + '/#ticket=' + pending.value;
  }
  // Only authenticated review images use local object URLs.
  const responseHeaders = controls ? { ...headers,
    'Content-Security-Policy': headers['Content-Security-Policy'].replace("img-src 'self';", "img-src 'self' blob:;"),
  } : headers;
  const server = http.createServer(async (req, res) => {
    const send = (status, data, mime = 'application/json') => {
      res.writeHead(status, { ...responseHeaders, 'Content-Type': mime + '; charset=utf-8' });
      res.end(data ?? '{}');
    };
    // Old bookmarks open the same dashboard. The core only serves assets and API requests.
    if (controls && req.url === '/control') req.url = '/';
    if (controls && (req.url.startsWith('/assets/') ||
        (req.url.startsWith('/api/') && !chatPath(req.url) && !['/api/entry', '/api/atlas', '/api/desktop-status', '/api/folder', '/api/thread-filter', '/api/posta/list', '/api/munkak/lista'].includes(req.url)))) {
      return controls(req, res);
    }
    const api = req.url.startsWith('/api/');
    const exchange = req.method === 'POST' && req.url === '/api/entry';
    if (exchange && (!pending || pending.expires <= Date.now())) return send(401);
    const denied = gate(req, { token: exchange ? pending.value : token, port: server.address().port, api });
    if (denied) return send(denied);
    if (exchange) {
      pending = null;
      req.resume();
      return send(200, JSON.stringify({ token }));
    }
    const key = req.method + ' ' + req.url;
    if (api) {
      try { return await handle(req, send, key); }
      catch { return send(500, '{"error":"unknown"}'); }
    }
    if (req.method !== 'GET') return send(405);
    const route = preview && ['/?lang=hu', '/?lang=en'].includes(req.url) ? '/' : req.url;
    const mime = assets.get(route);
    if (!mime) return send(404);
    try {
      const file = new URL('.' + (route === '/' ? '/index.html' : route), import.meta.url);
      if (preview && route === '/') {
        const html = previewHTML(fs.readFileSync(file, 'utf8')).replace('<html ', preview === 'registered' ? '<html data-preview data-workspace data-registered ' + (chat.codex ? 'data-codex-chat ' : '') + (chat.openai ? 'data-key-chat ' : '') : preview === 'workspace' ? '<html data-preview data-workspace ' : '<html data-preview ');
        return send(200, html, mime);
      }
      send(200, fs.readFileSync(file), mime);
    }
    catch { send(500); }
  });
  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });
  if (controls) controls = controls({ token, port: server.address().port });
  const origin = 'http://127.0.0.1:' + server.address().port;
  return { origin, token, launchURL, close: () => new Promise(resolve => server.close(resolve)) };
}

export function openBrowser({ launchURL }) {
  const link = launchURL();
  const windows = process.platform === 'win32';
  const child = windows
    ? spawn('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command',
      'Start-Process -FilePath ([Console]::In.ReadLine()) -ErrorAction Stop'],
      { windowsHide: true, stdio: ['pipe', 'ignore', 'ignore'] })
    : spawn(process.platform === 'darwin' ? 'open' : 'xdg-open', [link], { stdio: 'ignore' });
  if (windows) {
    child.stdin.on('error', () => {});
    child.stdin.end(link + '\n');
  }
  child.on('error', () => console.error('A böngésző nem indult el.'));
  child.on('exit', code => { if (code) console.error('A böngésző nem nyílt meg.'); });
}

export function interact(web, heading, headless) {
  console.log(heading + (headless ? '' : '\no + Enter  Megnyitás / Open') + '\nq + Enter  Bezárás / Close');
  const input = createInterface({ input: process.stdin });
  const stop = () => input.close();
  input.once('SIGINT', stop);
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  input.once('close', async () => {
    process.off('SIGINT', stop);
    process.off('SIGTERM', stop);
    try { await web.close(); }
    catch {
      console.error('A lezárás sikertelen. / Could not finish closing the panel.');
      process.exitCode = 1;
    }
  });
  input.on('line', line => {
    if (line.trim() === 'q') input.close();
    else if (!headless && line.trim() === 'o') openBrowser(web);
  });
  if (!headless) openBrowser(web);
}
