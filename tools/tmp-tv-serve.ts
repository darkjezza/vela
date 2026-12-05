// Temporary LAN server for TV testing: serves the web export at /vela/* and
// proxies everything else to the mock server on 127.0.0.1:7777. The TV sees a
// single Ether origin, which is what a release web build expects.
//   bun tools/tmp-tv-serve.ts
import { join, normalize, extname } from 'node:path';
import { stat } from 'node:fs/promises';

const DIST = 'apps/vela/dist-tv';
const PORT = 8899;
const MOCK = 'http://127.0.0.1:7777';
const TYPES: Record<string, string> = {
  '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.webmanifest': 'application/manifest+json',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.map': 'application/json',
};

Bun.serve({
  hostname: '0.0.0.0',
  port: PORT,
  async fetch(req) {
    const url = new URL(req.url);
    console.log(`${new Date().toISOString().slice(11, 19)} ${req.headers.get('x-forwarded-for') ?? 'tv'} ${req.method} ${url.pathname}${url.search}`);
    if ((url.pathname.startsWith('/vela/') || url.pathname === '/vela') && !url.pathname.startsWith('/vela/v0/')) {
      let path = normalize(join(DIST, decodeURIComponent(url.pathname.replace(/^\/vela/, ''))));
      if (!path.startsWith(normalize(DIST))) return new Response('no', { status: 403 });
      let file = Bun.file(path);
      if (!(await file.exists()) || (await stat(path)).isDirectory()) {
        // SPA fallback: /vela/<route> serves index.html
        path = join(DIST, 'index.html');
        file = Bun.file(path);
      }
      return new Response(file, { headers: { 'Content-Type': TYPES[extname(path)] ?? 'application/octet-stream' } });
    }
    const headers = new Headers(req.headers);
    headers.delete('origin');
    headers.delete('host');
    const body = req.method === 'GET' || req.method === 'HEAD' ? undefined : await req.arrayBuffer();
    // Plex endpoints are rewritten to same-origin by tv-nav.js; the worker
    // relays /api/v2/* to plex.tv and /__pms__/<host>/* to that plex.direct
    // server for clients on walled-garden TVs.
    let base = MOCK, path = url.pathname;
    if (path.startsWith('/api/v2/')) base = 'https://plex.tv';
    else if (path.startsWith('/__pms__/')) {
      const m = path.slice(9).match(/^([a-z0-9-]+(?:\.[a-z0-9-]+)*\.plex\.direct(?::\d+)?)(\/.*)?$/);
      if (!m) return new Response('bad pms host', { status: 400 });
      base = 'https://' + m[1]; path = m[2] || '/';
    }
    return fetch(base + path + url.search, { method: req.method, headers, body });
  },
});
console.log(`tv-test: http://<lan-ip>:${PORT}/vela/ (api -> ${MOCK})`);
