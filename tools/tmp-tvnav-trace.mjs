import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0,200)));
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
const label = () => page.evaluate(() => {
  const f = document.querySelector('.vela-tv-focus');
  const ae = document.activeElement;
  const d = el => el ? `${el.tagName}[${el.getAttribute('role')||''}] "${(el.getAttribute('aria-label')||el.textContent||'').slice(0,45).trim()}"` : 'null';
  const r = f ? f.getBoundingClientRect() : null;
  return `ring=${d(f)} ${r?`${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)}`:''} | active=${d(ae)}`;
});
for (const k of process.argv[2].split(',')) { await page.keyboard.press(k); await page.waitForTimeout(350); console.log(k.padEnd(10), await label()); }
await page.screenshot({ path: 'tools/tmp-shot.png' });
await browser.close();
