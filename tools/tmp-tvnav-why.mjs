import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(300);
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(700);
const out = await page.evaluate(() => {
  const c = document.querySelector('.vela-tv-focus');
  const a = document.activeElement;
  const r = c ? c.getBoundingClientRect() : null;
  const pr = c && c.parentElement ? c.parentElement.getBoundingClientRect() : null;
  const cs = c ? getComputedStyle(c) : null;
  return {
    ring: c ? `${c.tagName} "${(c.getAttribute('aria-label')||'').slice(0,40)}"` : 'none',
    own: r && `${r.width}x${r.height}`,
    parent: pr && `${pr.width}x${pr.height}`,
    pos: cs && cs.position,
    inDoc: c ? document.contains(c) : null,
    ariaHidden: c ? !!c.closest('[aria-hidden="true"],[inert]') : null,
    active: `${a.tagName} "${(a.getAttribute('aria-label')||'').slice(0,40)}"`,
    same: a === c,
  };
});
console.log(JSON.stringify(out, null, 1));
await browser.close();
