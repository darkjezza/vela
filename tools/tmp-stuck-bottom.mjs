// Reproduce "stuck at the bottom": press Down until seat stops moving,
// then press Up and report what the engine sees.
import { chromium } from 'playwright-core';

const URL = 'http://192.168.1.110:8899/vela/?tv=1&hl=1';
const browser = await chromium.launch({
  channel: 'msedge',
  headless: true,
  args: ['--window-size=1280,720'],
});
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded' });

// wait for home screen cards
await page.waitForFunction(
  () => document.querySelectorAll('[data-vela-row-item],[data-vela-focus]').length > 20,
  { timeout: 90000 }
);
await page.waitForTimeout(3000);

const seat = () => page.evaluate(() => {
  const el = document.activeElement;
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  return {
    tag: el && el.tagName,
    label: (el && el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('href'))) || '',
    cls: el && el.classList && el.classList.contains('vela-tv-focus'),
    top: r ? Math.round(r.top) : null,
    scrollY: Math.round(window.scrollY),
    ring: document.querySelectorAll('.vela-tv-focus').length,
  };
});

// instrument: expose candidates count + nearest for each direction
await page.evaluate(() => {
  window.__dbg = function () {
    const cur = document.activeElement;
    const FOCUSABLE = 'a[href],button,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"],[role="slider"],input,select,textarea,[tabindex="0"],[data-tv-focusable]';
    const els = [...document.querySelectorAll(FOCUSABLE)].filter(e => e.getAttribute('tabindex') !== '-1' && !e.closest('[aria-hidden="true"],[inert]'));
    const r = cur.getBoundingClientRect();
    const cy = r.top + r.height / 2, cx = r.left + r.width / 2;
    let up = 0, down = 0, inDom = 0;
    for (const e of els) {
      const er = e.getBoundingClientRect();
      if (er.width < 1 || er.height < 1) continue;
      inDom++;
      const ey = er.top + er.height / 2;
      if (ey < cy - 1) up++;
      if (ey > cy + 1) down++;
    }
    return { inDom, up, down, total: els.length };
  };
});

const press = async (key) => {
  await page.keyboard.press(key);
  await page.waitForTimeout(450);
};

console.log('--- going down ---');
for (let i = 0; i < 14; i++) {
  await press('ArrowDown');
  const s = await seat();
  const d = await page.evaluate(() => window.__dbg());
  console.log(`down${i}`, JSON.stringify(s), JSON.stringify(d));
}

console.log('--- coming back up ---');
for (let i = 0; i < 14; i++) {
  await press('ArrowUp');
  const s = await seat();
  const d = await page.evaluate(() => window.__dbg());
  console.log(`up${i}`, JSON.stringify(s), JSON.stringify(d));
}

await browser.close();
