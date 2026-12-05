const BASE = 'https://vela-prod.spiritnetworks.org';
const H = { Accept: 'application/json', 'X-Plex-Product': 'Vela', 'X-Plex-Version': '0.2.92', 'X-Plex-Client-Identifier': 'devin-tv-probe2', 'X-Plex-Platform': 'Web', 'X-Plex-Device': 'Browser', 'X-Plex-Device-Name': 'Devin probe' };

const pin = await (await fetch(`${BASE}/api/v2/pins?strong=false`, { method: 'POST', headers: H })).json();
console.log('PIN CODE:', pin.code, '— approve at https://plex.tv/link (15 min)');
let authToken = null;
for (let i = 0; i < 150 && !authToken; i++) {
  await new Promise(r => setTimeout(r, 4000));
  const p = await (await fetch(`${BASE}/api/v2/pins/${pin.id}?code=${pin.code}`, { headers: H })).json();
  authToken = p.authToken;
}
if (!authToken) { console.log('not approved'); process.exit(1); }
console.log('APPROVED');

const res = await (await fetch(`${BASE}/api/v2/resources?includeHttps=1&includeRelay=1`, { headers: { ...H, 'X-Plex-Token': authToken } })).json();
const servers = (Array.isArray(res) ? res : []).filter(r => (r.provides || '').includes('server'));
for (const s of servers) {
  console.log(`\nSERVER ${s.name} (${s.clientIdentifier}) owned=${s.owned}`);
  for (const c of s.connections || []) {
    const origin = c.uri.replace(/\/+$/, '');
    console.log(`  ${origin} local=${c.local} relay=${c.relay}`);
    for (const [label, hdrs] of [['noToken', H], ['token', { ...H, 'X-Plex-Token': s.accessToken }]]) {
      try {
        const r = await fetch(origin + '/identity', { headers: hdrs, redirect: 'error', signal: AbortSignal.timeout(6000) });
        let mid = '';
        if (r.ok) { const j = await r.json().catch(() => ({})); mid = j.MediaContainer?.machineIdentifier || ''; }
        console.log(`    /identity ${label}: ${r.status} ${mid ? 'machine=' + (mid === s.clientIdentifier ? 'MATCH' : mid.slice(0, 20)) : ''}`);
      } catch (e) { console.log(`    /identity ${label}: FAIL ${(e.cause?.code || e.message || '').slice(0, 70)}`); }
    }
    try {
      const r = await fetch(origin + '/vela/v0/capabilities', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(4000) });
      console.log(`    /vela/v0/capabilities (ether probe): ${r.status}`);
    } catch (e) { console.log(`    ether probe: FAIL ${(e.cause?.code || e.message || '').slice(0, 50)}`); }
  }
}
// and the known ether origin
console.log('\nvela.spiritnetworks.org ether check:');
try {
  const r = await fetch('https://vela.spiritnetworks.org/vela/v0/capabilities', { signal: AbortSignal.timeout(5000) });
  console.log('  capabilities:', r.status);
  const j = await r.json().catch(() => ({}));
  console.log('  server:', JSON.stringify(j.server || j.name || '').slice(0, 120));
} catch (e) { console.log('  FAIL', e.message); }
