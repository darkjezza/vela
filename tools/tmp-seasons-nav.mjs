import { chromium } from 'playwright-core';

const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', e => console.log('PAGEERROR', e.message));
await page.goto('http://192.168.1.110:8899/vela/title/show-meridian?tv=1&hl=4', { waitUntil: 'domcontentloaded' });
await page.waitForTimeout(12000);

const seat = () => page.evaluate(() => {
  const el = document.activeElement;
  const r = el && el.getBoundingClientRect ? el.getBoundingClientRect() : null;
  return {
    label: (el && el.getAttribute && (el.getAttribute('aria-label') || el.getAttribute('href') || el.tagName)) || '',
    y: r ? Math.round(r.top) : null,
  };
});

const press = async (key) => { await page.keyboard.press(key); await page.waitForTimeout(400); };

console.log('start', JSON.stringify(await seat()));
for (const k of ['ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowDown','ArrowUp','ArrowUp']) {
  await press(k);
  console.log(k, JSON.stringify(await seat()));
}
// try reaching seasons from the resume button: go up to top then right/down
for (const k of ['ArrowUp','ArrowUp','ArrowUp','ArrowRight','ArrowRight','ArrowDown']) {
  await press(k);
  console.log('p2', k, JSON.stringify(await seat()));
}
await browser.close();
