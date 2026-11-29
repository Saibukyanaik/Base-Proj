// Capture a landing page for the fly-over film.
// usage: node capture.js <url> [outDir]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const url = process.argv[2] || 'file://' + path.resolve(__dirname, 'site/index.html');
const out = path.resolve(process.argv[3] || path.join(__dirname, 'out/capture'));
const PAD = 28;

(async () => {
  fs.mkdirSync(out, { recursive: true });
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2 });
  await page.goto(url, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  // scroll once to the bottom so lazy images and scroll animations finish
  await page.evaluate(async () => {
    for (let y = 0; y < document.documentElement.scrollHeight; y += 400) { window.scrollTo(0, y); await new Promise(r => setTimeout(r, 60)); }
    window.scrollTo(0, document.documentElement.scrollHeight); await new Promise(r => setTimeout(r, 400));
    window.scrollTo(0, 0); await new Promise(r => setTimeout(r, 300));
  });
  await page.waitForLoadState('networkidle');
  // Auto-mark pieces if the page has no data-layer marks (for external pages).
  await page.evaluate(() => {
    if (document.querySelector('[data-layer]')) return;
    for (const im of document.querySelectorAll('img')) { const r = im.getBoundingClientRect(); if (r.width > 160 && r.height > 120) im.setAttribute('data-layer', 'photo'); }
  });
  const layers = await page.evaluate(() => {
    document.querySelectorAll('[data-layer]').forEach((e, i) => e.setAttribute('data-li', i));
    const secs = [...document.querySelectorAll('body > section, body > footer')];
    return [...document.querySelectorAll('[data-layer]')].map((e, i) => {
      const r = e.getBoundingClientRect();
      const sec = secs.find(s => s.contains(e));
      return { i, role: e.dataset.layer, section: sec ? (sec.id || sec.tagName.toLowerCase()) : '',
        x: r.left + scrollX, y: r.top + scrollY, w: r.width, h: r.height,
        radius: parseFloat(getComputedStyle(e).borderTopLeftRadius) || 0 };
    });
  });
  const H = await page.evaluate(() => document.documentElement.scrollHeight);
  const sections = await page.evaluate(() => [...document.querySelectorAll('body > section, body > footer, h1, h2')].map(e => {
    const r = e.getBoundingClientRect(); return { tag: e.tagName.toLowerCase(), id: e.id, text: e.textContent.trim().slice(0, 40), y: r.top + scrollY, h: r.height };
  }));
  // full page with the lifting pieces hidden
  await page.addStyleTag({ content: '[data-layer].__hide{visibility:hidden!important}' });
  await page.evaluate(() => document.querySelectorAll('[data-layer]').forEach(e => e.classList.add('__hide')));
  await page.screenshot({ path: path.join(out, 'page.png'), fullPage: true });
  // each piece alone on transparency
  await page.evaluate(() => document.querySelectorAll('[data-layer]').forEach(e => e.classList.remove('__hide')));
  await page.addStyleTag({ content: `html.__solo,html.__solo body,html.__solo section,html.__solo footer{background:transparent!important}
    html.__solo body *{visibility:hidden!important} html.__solo [data-solo],html.__solo [data-solo] *{visibility:visible!important}
    [data-layer]{box-shadow:none!important}` });
  await page.evaluate(() => document.documentElement.classList.add('__solo'));
  for (const L of layers) {
    await page.evaluate(i => { document.querySelectorAll('[data-solo]').forEach(e => e.removeAttribute('data-solo')); document.querySelector(`[data-li="${i}"]`).setAttribute('data-solo', ''); }, L.i);
    L.file = `layer_${String(L.i).padStart(2, '0')}.png`;
    L.pad = PAD;
    await page.screenshot({ path: path.join(out, L.file), fullPage: true, omitBackground: true,
      clip: { x: L.x - PAD, y: L.y - PAD, width: L.w + PAD * 2, height: L.h + PAD * 2 } });
  }
  fs.writeFileSync(path.join(out, 'layers.json'), JSON.stringify({ url, width: 1440, height: H, scale: 2, pad: PAD, layers, sections }, null, 1));
  console.log('page height', H, 'layers', layers.length);
  for (const s of sections) console.log(s.tag, s.id, Math.round(s.y), Math.round(s.h), s.text);
  await browser.close();
})();
