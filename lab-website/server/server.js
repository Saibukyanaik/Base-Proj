/* ==========================================================================
   LabSetu server for your own computer: serves the website and runs the API
   (login OTP + booking/report SMS through "SMS Gateway for Android").
   The API logic lives in api-core.js and is shared with the Netlify version.

   No npm install needed (Node.js 18+). Start with:   node server/server.js
   Settings come from environment variables or server/.env (see .env.example).
   ========================================================================== */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const { createApi } = require("./api-core");

loadEnvFile(path.join(__dirname, ".env"));
const PORT = +process.env.PORT || 8080;
const HOST = process.env.HOST || "0.0.0.0";
const SITE_DIR = path.resolve(__dirname, "..");
const api = createApi({ env: process.env });

/* ---------- static files ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon" };
const PRIVATE = ["server", "netlify", "node_modules", "dist"].map((d) => path.join(SITE_DIR, d));
function serveStatic(req, res, url) {
  let rel;
  try { rel = decodeURIComponent(url.pathname); } catch { return json(res, 400, { error: "Bad request" }); }
  if (rel === "/") rel = "/index.html";
  const file = path.resolve(SITE_DIR, "." + rel);
  const ext = path.extname(file).toLowerCase();
  // only site files: never the server code, dotfiles or anything outside the site
  if (!file.startsWith(SITE_DIR + path.sep) || PRIVATE.some((d) => file.startsWith(d)) || /[\\/]\./.test(rel) || !TYPES[ext])
    return notFound(res);
  fs.readFile(file, (err, data) => {
    if (err) return notFound(res);
    res.writeHead(200, { "Content-Type": TYPES[ext], "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600", "X-Content-Type-Options": "nosniff" });
    res.end(data);
  });
}

/* branded 404 page (same one Netlify shows) */
function notFound(res) {
  fs.readFile(path.join(SITE_DIR, "404.html"), (err, data) => {
    if (err) return json(res, 404, { error: "Not found" });
    res.writeHead(404, { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-cache" });
    res.end(data);
  });
}

/* ---------- helpers ---------- */
function json(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function readJson(req) {
  return new Promise((resolve) => {
    let size = 0, chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 10000) { resolve(null); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch { resolve(null); } });
    req.on("error", () => resolve(null));
  });
}
function loadEnvFile(p) {
  try {
    for (const line of fs.readFileSync(p, "utf8").split(/\r?\n/)) {
      const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
      if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
    }
  } catch {}
}

/* ---------- start ---------- */
const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) {
    try {
      const body = req.method === "POST" ? await readJson(req) : null;
      const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();
      const r = await api.handle({ method: req.method, path: url.pathname, auth: req.headers.authorization, ip, body });
      return json(res, r.status, r.body);
    } catch (e) { console.error(e); return json(res, 500, { error: "Server error" }); }
  }
  if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
  serveStatic(req, res, url);
});
server.listen(PORT, HOST, async () => {
  await api.loadConfig();
  const C = api.CFG;
  console.log(`${C.brand} running on http://localhost:${PORT}`);
  console.log(api.smsReady ? `OTP: real SMS via ${C.gatewayUrl}` : C.demo ? "OTP: DEMO mode (code returned to browser, no SMS sent)" : "OTP: SMS not configured – set SMSGATE_USERNAME and SMSGATE_PASSWORD (see server/.env.example)");
  if (api.ephemeralSecret) console.log("Tip: set OTP_SECRET so logins survive a server restart.");
});
module.exports = server;
