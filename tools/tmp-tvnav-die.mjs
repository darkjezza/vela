import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
const out = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const log = [];
  // pick a card anchor like the engine would
  const a = [...document.querySelectorAll('a[data-vela-focus]')].find(el => el.getBoundingClientRect().top > 200);
  if (!a) return 'no anchor';
  a.focus();
  for (let i = 0; i < 14; i++) {
    await sleep(60);
    log.push(`t=${i * 60}ms contains(a)=${document.contains(a)} active=${(document.activeElement.getAttribute('aria-label') || document.activeElement.tagName).slice(0, 45)}`);
    if (document.contains(a) && document.activeElement === a) { log.push('STABLE'); break; }
  }
  return log;
});
console.log(Array.isArray(out) ? out.join('\n') : out);
await browser.close();
