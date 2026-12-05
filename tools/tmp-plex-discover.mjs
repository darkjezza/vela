// Walk the app's Plex link flow through the worker proxy and see what server
// discovery produces + whether each advertised address can be verified.
const BASE = 'https://vela-prod.spiritnetworks.org';
const H = { Accept: 'application/json', 'X-Plex-Product': 'Vela', 'X-Plex-Version': '0.2.92', 'X-Plex-Client-Identifier': 'devin-tv-probe', 'X-Plex-Platform': 'Web', 'X-Plex-Device': 'Browser', 'X-Plex-Device-Name': 'Devin probe' };

const pin = await (await fetch(`${BASE}/api/v2/pins?strong=false`, { method: 'POST', headers: H })).json();
console.log('PIN CODE:', pin.code, '— approve at https://plex.tv/link within 15 min');
console.log('pin id:', pin.id, 'expires:', pin.expiresAt);

let authToken = null;
for (let i = 0; i < 120 && !authToken; i++) {
  await new Promise(r => setTimeout(r, 5000));
  const p = await (await fetch(`${BASE}/api/v2/pins/${pin.id}?code=${pin.code}`, { headers: H })).json();
  authToken = p.authToken;
  if (i % 6 === 0) console.log('waiting for approval…');
}
if (!authToken) { console.log('PIN never approved'); process.exit(1); }
console.log('APPROVED');

const res = await (await fetch(`${BASE}/api/v2/resources?includeHttps=1&includeRelay=1`, { headers: { ...H, 'X-Plex-Token': authToken } })).json();
const servers = (Array.isArray(res) ? res : []).filter(r => (r.provides || '').includes('server'));
for (const s of servers) {
  console.log(`\nSERVER ${s.name} (${s.clientIdentifier}) owned=${s.owned}`);
  for (const c of s.connections || []) {
    console.log(`  conn: ${c.uri} local=${c.local} relay=${c.relay} proto=${c.protocol}`);
    // The app's verifiedOrigins step: GET <origin>/identity (client-side on the TV)
    try {
      const r = await fetch(c.uri + 'identity', { headers: H, redirect: 'error', signal: AbortSignal.timeout(6000) });
      const ok = r.ok ? 'reachable+' + r.status : 'http-' + r.status;
      let mid = '';
      if (r.ok) { const j = await r.json(); mid = j.MediaContainer?.machineIdentifier || ''; }
      console.log(`    /identity: ${ok} machine=${mid === s.clientIdentifier ? 'MATCH' : mid}`);
      // probeEther: does this origin answer as an Ether server?
      if (r.ok) {
        try {
          const e = await fetch(c.uri + 'vela/v0/capabilities', { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(5000) });
          console.log(`    ether probe (/vela/v0/capabilities): ${e.status}`);
        } catch (e) { console.log(`    ether probe: ${e.message.slice(0, 60)}`); }
      }
    } catch (e) {
      console.log(`    /identity: FAIL ${(e.cause?.code || e.message || '').slice(0, 80)}`);
    }
  }
}
