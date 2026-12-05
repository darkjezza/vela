// Verify: arrows land on cards; from a card, pressing toward an inner label
// descends onto it; Enter on a label navigates to its destination.
import { chromium } from 'playwright-core';

const URL = 'http://192.168.1.110:8899/vela/?tv=1&hl=2';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto(URL, { waitUntil: 'domcontentloaded' });
await page.waitForFunction(
  () => document.querySelectorAll('[data-vela-row-item],[data-vela-focus]').length > 20,
  { timeout: 90000 }
);
await page.waitForTimeout(3000);

const seat = () => page.evaluate(() => {
  const el = document.activeElement;
  return {
    tag: el && el.tagName,
    label: (el && el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('href'))) || '',
    href: (el && el.getAttribute && el.getAttribute('href')) || '',
  };
});

// Find a card whose region contains a buried small link.
const probe = await page.evaluate(() => {
  const links = [...document.querySelectorAll('a[href]')].filter(e => e.getAttribute('tabindex') !== '-1' && !e.closest('[aria-hidden="true"],[inert]'));
  const small = links.filter(e => {
    const r = e.getBoundingClientRect();
    return (r.height <= 24 || r.width <= 24) && r.width > 1;
  });
  return small.slice(0, 10).map(e => ({
    label: e.getAttribute('aria-label') || e.textContent.trim().slice(0, 40),
    href: e.getAttribute('href'),
    rect: e.getBoundingClientRect().toJSON(),
  }));
});
console.log('small links in DOM:', JSON.stringify(probe, null, 1));

// Walk down to a card row, then try to descend: press each direction while
// seated on a card and see if a small link gets the seat.
const press = async (key) => { await page.keyboard.press(key); await page.waitForTimeout(400); };
await press('ArrowDown'); console.log('seat1', JSON.stringify(await seat()));
// try descending into inner labels from the first card
for (const k of ['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp']) {
  await press(k);
  console.log(k, JSON.stringify(await seat()));
}
await browser.close();
