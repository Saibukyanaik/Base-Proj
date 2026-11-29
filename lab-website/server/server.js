/* ==========================================================================
   LabSetu server: serves the website and sends real login OTPs by SMS
   through "SMS Gateway for Android" (https://github.com/capcom6/android-sms-gateway).

   No npm install needed (Node.js 18+). Start with:   node server/server.js
   Settings come from environment variables or server/.env (see .env.example).
   ========================================================================== */
"use strict";
const http = require("http");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

/* ---------- settings ---------- */
loadEnvFile(path.join(__dirname, ".env"));
const env = process.env;
const CFG = {
  port: +env.PORT || 8080,
  host: env.HOST || "0.0.0.0",
  // Cloud mode: https://api.sms-gate.app/3rdparty/v1   Local mode: http://<phone-ip>:8080
  gatewayUrl: (env.SMSGATE_URL || "https://api.sms-gate.app/3rdparty/v1").replace(/\/+$/, ""),
  gatewayUser: env.SMSGATE_USERNAME || "",
  gatewayPass: env.SMSGATE_PASSWORD || "",
  simNumber: env.SMSGATE_SIM ? +env.SMSGATE_SIM : undefined, // 1 or 2 on dual-SIM phones
  brand: env.BRAND_NAME || "LabSetu",
  otpLength: 6,
  otpTtlSec: +env.OTP_TTL_SECONDS || 300,
  resendSec: +env.OTP_RESEND_SECONDS || 30,
  maxPerHour: +env.OTP_MAX_PER_HOUR || 5,
  maxTries: 5,
  webOtpDomain: env.WEB_OTP_DOMAIN || "",   // e.g. labsetu.in → Android Chrome can auto-fill the OTP
  secret: env.OTP_SECRET || crypto.randomBytes(32).toString("hex"),
  demo: env.OTP_DEMO === "1",               // no SMS: OTP is returned to the browser (testing only!)
  labPin: env.LAB_PIN || "",                // lab desk PIN, checked here so only the lab can text patients
  partnerLab: env.PARTNER_LAB || "the lab",
  siteUrl: (env.SITE_URL || "").replace(/\/+$/, ""),
  timeZone: env.TIMEZONE || "Asia/Kolkata",
  notifyPerHour: +env.NOTIFY_MAX_PER_HOUR || 10, // booking/report SMS per patient number per hour
};
const SITE_DIR = path.resolve(__dirname, "..");
const smsReady = !!(CFG.gatewayUser && CFG.gatewayPass);

/* ---------- OTP store (in memory; fine for one server process) ---------- */
const otps = new Map();      // phone -> { hash, exp, tries, sentAt }
const sendLog = new Map();   // key (phone / ip) -> [timestamps]
const hashOtp = (phone, code) => crypto.createHmac("sha256", CFG.secret).update(phone + ":" + code).digest("hex");
const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
function allowed(key, max, windowMs) {
  const now = Date.now(), list = (sendLog.get(key) || []).filter((t) => now - t < windowMs);
  sendLog.set(key, list);
  return list.length < max;
}
function noteSend(key) { (sendLog.get(key) || sendLog.set(key, []).get(key)).push(Date.now()); }
setInterval(() => { const now = Date.now(); for (const [k, v] of otps) if (v.exp < now) otps.delete(k); }, 60000).unref();

/* ---------- session tokens (signed, no database needed) ---------- */
function makeToken(payload, ttlMs = 30 * 864e5) {
  const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString("base64url");
  return body + "." + crypto.createHmac("sha256", CFG.secret).update(body).digest("base64url");
}
function readToken(req) {
  const t = String(req.headers.authorization || "").replace(/^Bearer\s+/i, "");
  const [body, sig] = t.split(".");
  if (!body || !sig) return null;
  const good = crypto.createHmac("sha256", CFG.secret).update(body).digest("base64url");
  if (!safeEq(sig, good)) return null;
  try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
}

/* ---------- booking / report SMS templates ----------
   Built here from checked fields only, so nobody can use the gateway to send their own text.
   Plain ASCII ("Rs", not the rupee sign) keeps each SMS in one 160-character part. */
const fmtWhen = (t) => new Date(t).toLocaleString("en-IN", { timeZone: CFG.timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }).replace(/\bam\b/, "AM").replace(/\bpm\b/, "PM");
const fmtClock = (t) => new Date(t).toLocaleString("en-IN", { timeZone: CFG.timeZone, hour: "numeric", minute: "2-digit", hour12: true }).replace(/\bam\b/, "AM").replace(/\bpm\b/, "PM");
const rs = (n) => "Rs " + Number(n).toLocaleString("en-IN");
const TEMPLATES = {
  // sent by the patient's own browser, only to the patient's verified number
  booking: { by: "patient", text: (b) => `${CFG.brand}: Booking ${b.id} confirmed. Visit ${CFG.partnerLab} on ${fmtWhen(b.slot)}. Visit code ${b.visitCode}. ${b.paid ? "Paid " + rs(b.total) : "Pay " + rs(b.total) + " at the lab"}.` },
  cancel:  { by: "patient", text: (b) => `${CFG.brand}: Booking ${b.id} is cancelled.${b.paid ? " Your " + rs(b.total) + " will be refunded in 3-5 working days." : ""}` },
  // sent by the lab desk after its PIN login
  collected: { by: "lab", text: (b) => `${CFG.brand}: Sample for ${b.id} collected at ${fmtClock(b.at)}. Your report will be ready by ${fmtClock(b.eta)}.` },
  ready:     { by: "lab", text: (b) => `${CFG.brand}: Your lab report for ${b.id} is ready. Open My Reports${CFG.siteUrl ? " at " + CFG.siteUrl : " on the " + CFG.brand + " website"} to view it.` },
  paid:      { by: "lab", text: (b) => `${CFG.brand}: Payment of ${rs(b.total)} received for ${b.id}. Thank you!` },
};
const DAY = 864e5;
const isTime = (t) => Number.isFinite(t) && Math.abs(t - Date.now()) < 31 * DAY;
function checkBooking(kind, b) {
  if (!b || typeof b !== "object") return "Missing booking details.";
  if (!/^LS\d{6}-\d{4}$/.test(String(b.id))) return "Bad booking ID.";
  const needs = { booking: ["slot", "visitCode", "total"], cancel: ["total"], collected: ["at", "eta"], ready: [], paid: ["total"] }[kind];
  for (const k of needs) {
    if (k === "visitCode" && !/^\d{4}$/.test(String(b.visitCode))) return "Bad visit code.";
    if (k === "total" && !(Number.isInteger(b.total) && b.total >= 0 && b.total <= 100000)) return "Bad amount.";
    if (["slot", "at", "eta"].includes(k) && !isTime(b[k])) return "Bad time.";
  }
  b.paid = b.paid === true;
  return null;
}

/* ---------- send SMS through SMS Gateway for Android ---------- */
async function sendSms(phone, text, ttlSec = CFG.otpTtlSec) {
  const res = await fetch(CFG.gatewayUrl + "/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: "Basic " + Buffer.from(CFG.gatewayUser + ":" + CFG.gatewayPass).toString("base64"),
    },
    body: JSON.stringify({
      textMessage: { text },
      phoneNumbers: ["+91" + phone],
      ttl: ttlSec,                 // drop the SMS if the phone can't send it in time (OTP: before it expires)
      priority: 100,               // >= 100 skips the app's send limits/delays: OTPs go out first
      withDeliveryReport: true,
      ...(CFG.simNumber ? { simNumber: CFG.simNumber } : {}),
    }),
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) {
    const detail = await res.text().catch(() => "");
    throw new Error(`SMS gateway answered ${res.status} ${detail.slice(0, 200)}`);
  }
  return res.json().catch(() => ({}));
}

/* ---------- API ---------- */
async function api(req, res, url) {
  const ip = (req.headers["x-forwarded-for"] || req.socket.remoteAddress || "").split(",")[0].trim();

  if (url.pathname === "/api/config" && req.method === "GET")
    return json(res, 200, { otp: smsReady ? "sms" : CFG.demo ? "server-demo" : "off", otpLength: CFG.otpLength, resendSeconds: CFG.resendSec, labLogin: !!CFG.labPin });

  if (req.method !== "POST") return json(res, 405, { error: "Method not allowed" });
  const body = await readJson(req).catch(() => null);
  if (!body) return json(res, 400, { error: "Bad request" });

  /* lab desk login: the PIN is checked here, not in the browser */
  if (url.pathname === "/api/lab/login") {
    if (!CFG.labPin) return json(res, 503, { error: "Lab login is not set up. Add LAB_PIN to server/.env." });
    if (!allowed("lab:" + ip, 5, 15 * 60e3)) return json(res, 429, { error: "Too many wrong PINs. Try again in 15 minutes." });
    const a = crypto.createHash("sha256").update(String(body.pin || "")).digest("hex");
    const b = crypto.createHash("sha256").update(CFG.labPin).digest("hex");
    if (!safeEq(a, b)) { noteSend("lab:" + ip); return json(res, 401, { error: "Wrong PIN" }); }
    return json(res, 200, { ok: true, token: makeToken({ role: "lab" }, 12 * 3600e3) });
  }

  /* booking & report SMS: fixed templates only; patients can text only their own number */
  if (url.pathname === "/api/notify") {
    const who = readToken(req);
    if (!who) return json(res, 401, { error: "Please log in again to get SMS updates." });
    const t = TEMPLATES[body.kind];
    if (!t) return json(res, 400, { error: "Unknown message type." });
    const role = who.role === "lab" ? "lab" : "patient";
    if (t.by !== role) return json(res, 403, { error: "Not allowed." });
    const to = role === "patient" ? who.phone : String(body.phone || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
    if (!/^[6-9]\d{9}$/.test(to)) return json(res, 400, { error: "Bad phone number." });
    const bad = checkBooking(body.kind, body.booking);
    if (bad) return json(res, 400, { error: bad });
    if (!allowed("n:" + to, CFG.notifyPerHour, 3600e3)) return json(res, 429, { error: "Too many SMS to this number. Try later." });
    if (!smsReady && !CFG.demo) return json(res, 503, { error: "SMS is not set up on the server yet." });
    const text = t.text(body.booking);
    if (smsReady) {
      try { await sendSms(to, text, 6 * 3600); }
      catch (e) { console.error(`[sms] ${body.kind} failed for ******${to.slice(-4)}:`, e.message); return json(res, 502, { error: "We couldn't send the SMS right now." }); }
    }
    noteSend("n:" + to);
    console.log(`[sms] ${body.kind} ${body.booking.id} sent to ******${to.slice(-4)}${smsReady ? "" : " (demo, not sent)"}`);
    return json(res, 200, { ok: true, ...(smsReady ? {} : { demoText: text }) });
  }

  const phone = String(body.phone || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  if (!/^[6-9]\d{9}$/.test(phone)) return json(res, 400, { error: "Enter a valid 10-digit Indian mobile number." });

  if (url.pathname === "/api/otp/send") {
    if (!smsReady && !CFG.demo) return json(res, 503, { error: "SMS is not set up on the server yet." });
    const prev = otps.get(phone);
    if (prev && Date.now() - prev.sentAt < CFG.resendSec * 1000)
      return json(res, 429, { error: `Please wait ${Math.ceil((prev.sentAt + CFG.resendSec * 1000 - Date.now()) / 1000)} seconds before asking for a new OTP.` });
    if (!allowed("p:" + phone, CFG.maxPerHour, 3600e3) || !allowed("i:" + ip, CFG.maxPerHour * 4, 3600e3))
      return json(res, 429, { error: "Too many OTP requests. Please try again in an hour." });

    const code = String(crypto.randomInt(0, 10 ** CFG.otpLength)).padStart(CFG.otpLength, "0");
    let text = `${code} is your ${CFG.brand} login OTP. Valid for ${Math.round(CFG.otpTtlSec / 60)} minutes. Do not share it with anyone.`;
    if (CFG.webOtpDomain) text += `\n\n@${CFG.webOtpDomain} #${code}`;

    if (smsReady) {
      try { await sendSms(phone, text); }
      catch (e) { console.error("[otp] send failed for ******" + phone.slice(-4) + ":", e.message); return json(res, 502, { error: "We couldn't send the SMS right now. Please try again in a minute." }); }
    }
    otps.set(phone, { hash: hashOtp(phone, code), exp: Date.now() + CFG.otpTtlSec * 1000, tries: 0, sentAt: Date.now() });
    noteSend("p:" + phone); noteSend("i:" + ip);
    console.log(`[otp] sent to ******${phone.slice(-4)}${smsReady ? "" : " (demo, not sent)"}`);
    return json(res, 200, { ok: true, resendSeconds: CFG.resendSec, ...(smsReady ? {} : { demoCode: code }) });
  }

  if (url.pathname === "/api/otp/verify") {
    const code = String(body.code || "");
    const o = otps.get(phone);
    if (!o) return json(res, 400, { error: "Please request an OTP first.", reason: "none" });
    if (Date.now() > o.exp) { otps.delete(phone); return json(res, 400, { error: "This OTP has expired. Tap Resend.", reason: "expired" }); }
    if (o.tries >= CFG.maxTries) return json(res, 429, { error: "Too many attempts. Tap Resend for a new OTP.", reason: "locked" });
    if (!/^\d+$/.test(code) || !safeEq(hashOtp(phone, code), o.hash)) { o.tries++; return json(res, 400, { error: "That OTP is not correct. Try again.", reason: "wrong" }); }
    otps.delete(phone);
    return json(res, 200, { ok: true, token: makeToken({ phone }) });
  }
  return json(res, 404, { error: "Not found" });
}

/* ---------- static files ---------- */
const TYPES = { ".html": "text/html; charset=utf-8", ".css": "text/css", ".js": "text/javascript", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".ico": "image/x-icon" };
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === "/") rel = "/index.html";
  const file = path.resolve(SITE_DIR, "." + rel);
  const ext = path.extname(file).toLowerCase();
  // only site files: never the server folder, dotfiles or anything outside the site
  if (!file.startsWith(SITE_DIR + path.sep) || file.startsWith(path.join(SITE_DIR, "server")) || /[\\/]\./.test(rel) || !TYPES[ext])
    return json(res, 404, { error: "Not found" });
  fs.readFile(file, (err, data) => {
    if (err) return json(res, 404, { error: "Not found" });
    res.writeHead(200, { "Content-Type": TYPES[ext], "Cache-Control": ext === ".html" ? "no-cache" : "public, max-age=3600", "X-Content-Type-Options": "nosniff" });
    res.end(data);
  });
}

/* ---------- helpers ---------- */
function json(res, status, obj) {
  res.writeHead(status, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  res.end(JSON.stringify(obj));
}
function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0, chunks = [];
    req.on("data", (c) => { size += c.length; if (size > 10000) { reject(new Error("too big")); req.destroy(); } else chunks.push(c); });
    req.on("end", () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString() || "{}")); } catch (e) { reject(e); } });
    req.on("error", reject);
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
const server = http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) return api(req, res, url).catch((e) => { console.error(e); json(res, 500, { error: "Server error" }); });
  if (req.method !== "GET" && req.method !== "HEAD") return json(res, 405, { error: "Method not allowed" });
  serveStatic(req, res, url);
});
server.listen(CFG.port, CFG.host, () => {
  console.log(`${CFG.brand} running on http://localhost:${CFG.port}`);
  console.log(smsReady ? `OTP: real SMS via ${CFG.gatewayUrl}` : CFG.demo ? "OTP: DEMO mode (code returned to browser, no SMS sent)" : "OTP: SMS not configured – set SMSGATE_USERNAME and SMSGATE_PASSWORD (see server/.env.example)");
  if (!env.OTP_SECRET) console.log("Tip: set OTP_SECRET so logins survive a server restart.");
});
module.exports = server;
