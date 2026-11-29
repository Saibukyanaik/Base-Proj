// Render stills: node stills.js 0 1.6 2.5 ...   (env SUB=16 for motion blur subframes)
const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const serve = require('./serve');
const GPU_ARGS = process.platform === 'win32'
  ? ['--use-angle=d3d11', '--enable-gpu', '--ignore-gpu-blocklist']
  : ['--enable-gpu', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'];
module.exports.GPU_ARGS = GPU_ARGS;
module.exports.openFilm = async function openFilm(sub) {
  const { server, url } = await serve();
  const browser = await chromium.launch({ args: GPU_ARGS });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1152 }, deviceScaleFactor: 1 });
  page.on('console', m => { if (m.type() === 'error') console.error('[page]', m.text()); });
  await page.goto(`${url}/film/film.html?noplay&sub=${sub}`);
  await page.waitForFunction(() => window.READY || window.ERROR, null, { timeout: 180000 });
  const err = await page.evaluate(() => window.ERROR); if (err) throw new Error(err);
  return { page, close: async () => { await browser.close(); server.close(); } };
};
if (require.main === module) (async () => {
  const times = process.argv.slice(2).map(Number);
  const outDir = path.join(__dirname, 'out/stills'); fs.mkdirSync(outDir, { recursive: true });
  const { page, close } = await module.exports.openFilm(+(process.env.SUB || 16));
  console.log(await page.evaluate(() => filmInfo()));
  for (const t of times) {
    const t0 = Date.now();
    await page.evaluate(t => seek(t), t);
    const f = path.join(outDir, `still_${t.toFixed(2)}.png`);
    await page.locator('#out').screenshot({ path: f });
    console.log('t', t, '->', f, (Date.now() - t0) + 'ms');
  }
  await close();
})().catch(e => { console.error(e); process.exit(1); });
