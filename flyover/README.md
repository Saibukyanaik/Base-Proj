# Landing-page fly-over film

A 14.5s, 1440×1152, 60fps 3D fly-over of a landing page, rendered with WebGL2 in headless Chromium.

1. `node capture.js [url]`: captures the page (default: the demo in `site/`) into `out/capture/`: a full-page shot with the lifting pieces (`data-layer`) hidden, each piece alone on transparency with 28px padding, and `layers.json` with their positions.
2. Edit `film/config.js` with your brand, logo and closing line.
3. `node serve.js` and open `http://127.0.0.1:8123/film/film.html` for a live preview (`?sub=16` for motion blur).
4. `SUB=16 node stills.js 0 1.6 2.5 5 6.5 9.3 11` renders stills into `out/stills/`.
5. `node flowcheck.js <dir> && python3 flowcheck.py <dir>` measures page speed and zoom on a 30fps preview.

Every frame is a pure function of time: `seek(t)` in `film/film.js`. On Windows the scripts launch Chromium with `--use-angle=d3d11 --enable-gpu --ignore-gpu-blocklist`; elsewhere they use SwiftShader.
