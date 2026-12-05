import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
const out = await page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const log = [];
  // a card anchor in a row (like the engine's targets)
  const a = [...document.querySelectorAll('a[data-vela-row-item]')].find(el => el.getBoundingClientRect().top > 100);
  if (!a) return 'no anchor';
  a.focus({ preventScroll: true });
  a.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  for (let i = 0; i < 16; i++) {
    await sleep(70);
    const act = document.activeElement;
    log.push(`t=${i * 70}ms contains=${document.contains(a)} active=${(act.getAttribute('aria-label') || act.tagName).slice(0, 45)}`);
  }
  return log;
});
console.log(Array.isArray(out) ? out.join('\n') : out);
await browser.close();
