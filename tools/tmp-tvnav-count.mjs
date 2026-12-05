import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
// count focus moves + keydowns per press
await page.evaluate(() => {
  window.__moves = []; window.__keys = [];
  document.addEventListener('focusin', e => window.__moves.push((e.target.getAttribute('aria-label')||e.target.tagName).slice(0,40)), true);
  document.addEventListener('keydown', e => window.__keys.push(`${e.type}:${e.key}/${e.keyCode}`), true);
});
const snap = async tag => console.log(tag, JSON.stringify(await page.evaluate(() => ({k: window.__keys.slice(), m: window.__moves.slice()}))));
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500); await snap('DOWN1');
await page.evaluate(() => { window.__keys = []; window.__moves = []; });
await page.keyboard.press('ArrowRight'); await page.waitForTimeout(500); await snap('RIGHT');
await page.evaluate(() => { window.__keys = []; window.__moves = []; });
await page.keyboard.press('ArrowDown'); await page.waitForTimeout(500); await snap('DOWN2');
await browser.close();
