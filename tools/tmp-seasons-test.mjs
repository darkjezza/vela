// Inspect a show page: what do season controls look like to the engine?
import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://192.168.1.110:8899/vela/title/show-meridian?tv=1&hl=3', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(12000);

// dump all focusables with rects + labels
const dump = await page.evaluate(() => {
  const F = 'a[href],button,[role="button"],[role="link"],[role="tab"],[role="menuitem"],[role="option"],[role="switch"],[role="checkbox"],[role="radio"],[role="slider"],input,select,textarea,[tabindex="0"],[data-tv-focusable]';
  return [...document.querySelectorAll(F)].map(e => {
    const r = e.getBoundingClientRect();
    return {
      tag: e.tagName, role: e.getAttribute('role'), ti: e.getAttribute('tabindex'),
      label: (e.getAttribute('aria-label') || e.textContent.trim().slice(0, 50)),
      x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height),
      hidden: !!e.closest('[aria-hidden="true"],[inert]'),
    };
  }).filter(e => !e.hidden);
});
console.log(JSON.stringify(dump, null, 1));
await browser.close();
