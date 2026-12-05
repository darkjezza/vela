import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR:', String(e).slice(0,200)));
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href],[role="button"]', { timeout: 90000 });
await page.waitForTimeout(8000);
// simulate a couple of arrows then dump the focused element + nearby candidates
for (const k of ['ArrowDown','ArrowDown','ArrowRight']) { await page.keyboard.press(k); await page.waitForTimeout(400); }
const out = await page.evaluate(() => {
  const FOCUSABLE = 'a[href],button,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"],[role="slider"],input,select,textarea,[tabindex="0"],[data-tv-focusable]';
  const cur = document.querySelector('.vela-tv-focus');
  const info = el => {
    if (!el) return 'none';
    const r = el.getBoundingClientRect();
    const lbl = (el.getAttribute('aria-label') || el.textContent || '').slice(0,60).trim();
    return `${el.tagName}[${el.getAttribute('role')||''}] ${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)} "${lbl}" html=${el.outerHTML.slice(0,150)}`;
  };
  // the first 25 focusables with size, to see label-vs-card shape
  const all = [...document.querySelectorAll(FOCUSABLE)].filter(el => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width >= 2 && r.height >= 2 && cs.visibility !== 'hidden' && cs.display !== 'none';
  }).slice(0, 30).map(el => {
    const r = el.getBoundingClientRect();
    return `${el.tagName}[${el.getAttribute('role')||''}] ${Math.round(r.width)}x${Math.round(r.height)}@${Math.round(r.x)},${Math.round(r.y)} "${(el.getAttribute('aria-label')||el.textContent||'').slice(0,40).trim()}"`;
  });
  return { current: info(cur), count: all.length, all };
});
console.log('RING:', out.current);
console.log(out.all.join('\n'));
await browser.close();
