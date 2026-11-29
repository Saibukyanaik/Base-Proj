// Render a quick 30fps preview (no motion blur) of 0-9.25s and dump grayscale frames for flow measurement.
const { openFilm } = require('./stills');
const fs = require('fs'), path = require('path');
(async () => {
  const dir = process.argv[2]; fs.mkdirSync(dir, { recursive: true });
  const { page, close } = await openFilm(1);
  for (let i = 0; i * (1 / 30) <= 9.25; i++) {
    const b64 = await page.evaluate(t => { seek(t); const c = document.getElementById('out');
      const s = document.createElement('canvas'); s.width = 720; s.height = 576; s.getContext('2d').drawImage(c, 0, 0, 720, 576);
      const d = s.getContext('2d').getImageData(0, 0, 720, 576).data, g = new Uint8Array(720 * 576);
      for (let k = 0; k < g.length; k++) g[k] = (d[4 * k] * 77 + d[4 * k + 1] * 150 + d[4 * k + 2] * 29) >> 8;
      let str = ''; for (let k = 0; k < g.length; k += 8192) str += String.fromCharCode.apply(null, g.subarray(k, k + 8192)); return btoa(str); }, i / 30);
    fs.writeFileSync(path.join(dir, `f${String(i).padStart(4, '0')}.raw`), Buffer.from(b64, 'base64'));
  }
  await close();
})();
