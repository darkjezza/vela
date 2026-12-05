import { chromium } from 'playwright-core';
const browser = await chromium.launch({ channel: 'msedge', headless: true });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
await page.goto('http://192.168.1.110:8899/vela/?tv=1', { waitUntil: 'domcontentloaded' });
await page.waitForSelector('a[href]', { timeout: 90000 });
await page.waitForTimeout(8000);
const out = await page.evaluate(() => {
  const a = [...document.querySelectorAll('a')].find(el => (el.getAttribute('aria-label')||'').includes('Meridian'));
  const card = document.querySelector('[data-vela-focus="frame"]');
  const lbl = document.querySelector('a[href*="meridian"], a[href*="show"]');
  // dump ancestors of a small label link and the card anchor's children roles
  const chain = el => { const c=[]; let p=el; while(p&&c.length<7){ c.push(`${p.tagName}[${p.getAttribute('role')||''}]${p.hasAttribute&&p.hasAttribute('data-vela-focus')?'*focus*':''}${p.hasAttribute&&p.hasAttribute('data-vela-row-item')?'*row*':''} ${p.className&&p.className.toString().slice(0,40)||''}`); p=p.parentElement;} return c; };
  const sample = [...document.querySelectorAll('a')].filter(el=>{const r=el.getBoundingClientRect();return r.height<20&&r.height>2&&r.width<120}).slice(0,5).map(el=>({label:(el.textContent||'').slice(0,30),chain:chain(el).join(' < ')}));
  return { cardHtml: card ? card.outerHTML.slice(0,600) : 'none', sample };
});
console.log('CARD:', out.cardHtml, '\n');
out.sample.forEach(s => console.log('LABEL:', s.label, '\n ', s.chain, '\n'));
await browser.close();
