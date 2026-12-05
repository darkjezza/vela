// Vela web host worker: serves the static Expo export (apps/vela/dist-tv) under
// /vela and relays the Ether API to the real server. The release build treats
// its page origin as the Ether server, so /vela/v0/* and /vela/skins/* are
// proxied to the Ether deployment behind the vela.spiritnetworks.org tunnel;
// everything else is static with an SPA fallback to /vela/index.html.

const ETHER = 'https://vela.spiritnetworks.org';
const PLEX = 'https://plex.tv';
const API_PREFIXES = ['/vela/v0/', '/vela/skins/'];

function relay(request, base, path) {
  const url = new URL(request.url);
  const headers = new Headers(request.headers);
  headers.delete('host');
  headers.delete('origin');
  headers.delete('referer');
  const init = { method: request.method, headers, redirect: 'manual' };
  if (request.method !== 'GET' && request.method !== 'HEAD') init.body = request.body;
  return fetch(base + path + url.search, init);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;

    // Plex account calls (PIN linking, resources, home users) are issued
    // client-side; a walled-garden TV cannot reach the open web, so the
    // client rewrites https://plex.tv to same-origin and lands them here.
    if (path.startsWith('/api/v2/')) return relay(request, PLEX, path);
    // Plex-published server URIs (*​.plex.direct, including Ether answering
    // beside a PMS) likewise: /__pms__/<host:port>/<rest> relays to
    // https://<host:port>/<rest>. Hosts are pinned to the plex.direct suffix
    // so this is not an open proxy.
    if (path.startsWith('/__pms__/')) {
      const m = path.slice('/__pms__/'.length).match(/^([a-z0-9-]+(?:\.[a-z0-9-]+)*\.plex\.direct(?::\d+)?)(\/.*)?$/);
      if (m) return relay(request, 'https://' + m[1], m[2] || '/');
      return new Response('bad pms host', { status: 400 });
    }
    if (API_PREFIXES.some((p) => path.startsWith(p))) return relay(request, ETHER, path);

    if (path === '/' || path === '') return Response.redirect(url.origin + '/vela/', 302);

    // The export is rooted at /: the page lives at /vela/, so strip the base
    // before asking the assets binding for a file.
    const asset = new URL(request.url);
    asset.pathname = path.replace(/^\/vela(?=\/|$)/, '') || '/';
    let resp = await env.ASSETS.fetch(new Request(asset, request));
    if (resp.status === 404) {
      // '/' serves the index directly; '/index.html' would 307-canonicalize
      // back to '/' under the assets binding's trailing-slash handling.
      asset.pathname = '/';
      resp = await env.ASSETS.fetch(new Request(asset, request));
    }
    return resp;
  },
};
