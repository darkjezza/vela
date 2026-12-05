import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
await page.evaluate(() => {
  window.__calls = [];
  const orig = HTMLElement.prototype.focus;
  HTMLElement.prototype.focus = function (o) {
    window.__calls.push({
      who: (this.getAttribute('aria-label') || this.tagName).slice(0, 40),
      stack: (new Error().stack || '').split('\n').slice(1, 6).join(' <- ').slice(0, 400)
    });
    return orig.call(this, o);
  };
});
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(800);
const calls = await page.evaluate(() => window.__calls);
calls.forEach((c, i) => console.log(`#${i} ${c.who}\n   ${c.stack}\n`));
await browser.close();
