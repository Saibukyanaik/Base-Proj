/* ==========================================================================
   LabSetu API logic, shared by server/server.js (your own computer)
   and netlify/functions/api.mjs (online on Netlify).

   Login OTPs and booking/report SMS are sent through
   "SMS Gateway for Android" (https://github.com/capcom6/android-sms-gateway).
   State (OTPs, rate limits) lives in a small key/value `store`:
   in memory on your computer, Netlify Blobs online.
   ========================================================================== */
"use strict";
const crypto = require("crypto");

function readConfig(env) {
  return {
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
    secret: env.OTP_SECRET || "",
    demo: env.OTP_DEMO === "1",               // no SMS: OTP is returned to the browser (testing only!)
    labPin: env.LAB_PIN || "",                // lab desk PIN, checked here so only the lab can text patients
    partnerLab: env.PARTNER_LAB || "the lab",
    siteUrl: (env.SITE_URL || "").replace(/\/+$/, ""),
    timeZone: env.TIMEZONE || "Asia/Kolkata",
    notifyPerHour: +env.NOTIFY_MAX_PER_HOUR || 10, // booking/report SMS per patient number per hour
  };
}

/* simple in-memory store for one server process */
function memoryStore() {
  const m = new Map();
  setInterval(() => { const now = Date.now(); for (const [k, v] of m) if (v.exp && v.exp < now) m.delete(k); }, 60000).unref?.();
  return {
    async get(k) { const v = m.get(k); if (!v) return null; if (v.exp && v.exp < Date.now()) { m.delete(k); return null; } return v.val; },
    async set(k, val, ttlMs) { m.set(k, { val, exp: ttlMs ? Date.now() + ttlMs : 0 }); },
    async del(k) { m.delete(k); },
  };
}

function createApi({ env = process.env, store = memoryStore(), log = console } = {}) {
  const CFG = readConfig(env);
  const ephemeralSecret = !CFG.secret;
  if (ephemeralSecret) CFG.secret = crypto.randomBytes(32).toString("hex");
  const smsReady = !!(CFG.gatewayUser && CFG.gatewayPass);

  const safeEq = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
  const hashOtp = (phone, code) => crypto.createHmac("sha256", CFG.secret).update(phone + ":" + code).digest("hex");
  const cleanPhone = (p) => String(p || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");
  const validPhone = (p) => /^[6-9]\d{9}$/.test(p);
  const mask = (p) => "******" + String(p).slice(-4);

  /* rate limits: list of timestamps per key */
  async function allowed(key, max, windowMs) {
    const now = Date.now(), list = ((await store.get("log:" + key)) || []).filter((t) => now - t < windowMs);
    return list.length < max;
  }
  async function noteSend(key, windowMs) {
    const now = Date.now(), list = ((await store.get("log:" + key)) || []).filter((t) => now - t < windowMs);
    list.push(now);
    await store.set("log:" + key, list, windowMs);
  }

  /* signed tokens: patient {phone} after OTP, lab {role:"lab"} after PIN */
  function makeToken(payload, ttlMs = 30 * 864e5) {
    const body = Buffer.from(JSON.stringify({ ...payload, exp: Date.now() + ttlMs })).toString("base64url");
    return body + "." + crypto.createHmac("sha256", CFG.secret).update(body).digest("base64url");
  }
  function readToken(authHeader) {
    const [body, sig] = String(authHeader || "").replace(/^Bearer\s+/i, "").split(".");
    if (!body || !sig) return null;
    if (!safeEq(sig, crypto.createHmac("sha256", CFG.secret).update(body).digest("base64url"))) return null;
    try { const p = JSON.parse(Buffer.from(body, "base64url").toString()); return p.exp > Date.now() ? p : null; } catch { return null; }
  }

  /* booking / report SMS templates: built here from checked fields only, so nobody can use
     the gateway to send their own text. Plain ASCII ("Rs") keeps each SMS in one part. */
  const ampm = (s) => s.replace(/\bam\b/, "AM").replace(/\bpm\b/, "PM");
  const fmtWhen = (t) => ampm(new Date(t).toLocaleString("en-IN", { timeZone: CFG.timeZone, weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit", hour12: true }));
  const fmtClock = (t) => ampm(new Date(t).toLocaleString("en-IN", { timeZone: CFG.timeZone, hour: "numeric", minute: "2-digit", hour12: true }));
  const rs = (n) => "Rs " + Number(n).toLocaleString("en-IN");
  const TEMPLATES = {
    booking:   { by: "patient", text: (b) => `${CFG.brand}: Booking ${b.id} confirmed. Visit ${CFG.partnerLab} on ${fmtWhen(b.slot)}. Visit code ${b.visitCode}. ${b.paid ? "Paid " + rs(b.total) : "Pay " + rs(b.total) + " at the lab"}.` },
    cancel:    { by: "patient", text: (b) => `${CFG.brand}: Booking ${b.id} is cancelled.${b.paid ? " Your " + rs(b.total) + " will be refunded in 3-5 working days." : ""}` },
    collected: { by: "lab", text: (b) => `${CFG.brand}: Sample for ${b.id} collected at ${fmtClock(b.at)}. Your report will be ready by ${fmtClock(b.eta)}.` },
    ready:     { by: "lab", text: (b) => `${CFG.brand}: Your lab report for ${b.id} is ready. Open My Reports${CFG.siteUrl ? " at " + CFG.siteUrl : " on the " + CFG.brand + " website"} to view it.` },
    paid:      { by: "lab", text: (b) => `${CFG.brand}: Payment of ${rs(b.total)} received for ${b.id}. Thank you!` },
  };
  const isTime = (t) => Number.isFinite(t) && Math.abs(t - Date.now()) < 31 * 864e5;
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

  /* send one SMS through SMS Gateway for Android */
  async function sendSms(phone, text, ttlSec = CFG.otpTtlSec) {
    const res = await fetch(CFG.gatewayUrl + "/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Basic " + Buffer.from(CFG.gatewayUser + ":" + CFG.gatewayPass).toString("base64") },
      body: JSON.stringify({
        textMessage: { text },
        phoneNumbers: ["+91" + phone],
        ttl: ttlSec,               // drop the SMS if the phone can't send it in time (OTP: before it expires)
        priority: 100,             // >= 100 skips the app's send limits/delays
        withDeliveryReport: true,
        ...(CFG.simNumber ? { simNumber: CFG.simNumber } : {}),
      }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`SMS gateway answered ${res.status} ${(await res.text().catch(() => "")).slice(0, 200)}`);
    return res.json().catch(() => ({}));
  }

  const out = (status, body) => ({ status, body });

  /* handle one API request: { method, path, auth, ip, body } → { status, body } */
  async function handle({ method, path, auth, ip = "", body }) {
    if (path === "/api/config" && method === "GET")
      return out(200, { otp: smsReady ? "sms" : CFG.demo ? "server-demo" : "off", otpLength: CFG.otpLength, resendSeconds: CFG.resendSec, labLogin: !!CFG.labPin });
    if (method !== "POST") return out(405, { error: "Method not allowed" });
    if (!body || typeof body !== "object") return out(400, { error: "Bad request" });

    /* lab desk login: the PIN is checked here, not in the browser */
    if (path === "/api/lab/login") {
      if (!CFG.labPin) return out(503, { error: "Lab login is not set up. Add LAB_PIN to the server settings." });
      if (!(await allowed("lab:" + ip, 5, 15 * 60e3))) return out(429, { error: "Too many wrong PINs. Try again in 15 minutes." });
      const a = crypto.createHash("sha256").update(String(body.pin || "")).digest("hex");
      const b = crypto.createHash("sha256").update(CFG.labPin).digest("hex");
      if (!safeEq(a, b)) { await noteSend("lab:" + ip, 15 * 60e3); return out(401, { error: "Wrong PIN" }); }
      return out(200, { ok: true, token: makeToken({ role: "lab" }, 12 * 3600e3) });
    }

    /* booking & report SMS: fixed templates only; patients can text only their own number */
    if (path === "/api/notify") {
      const who = readToken(auth);
      if (!who) return out(401, { error: "Please log in again to get SMS updates." });
      const t = TEMPLATES[body.kind];
      if (!t) return out(400, { error: "Unknown message type." });
      const role = who.role === "lab" ? "lab" : "patient";
      if (t.by !== role) return out(403, { error: "Not allowed." });
      const to = role === "patient" ? who.phone : cleanPhone(body.phone);
      if (!validPhone(to)) return out(400, { error: "Bad phone number." });
      const bad = checkBooking(body.kind, body.booking);
      if (bad) return out(400, { error: bad });
      if (!(await allowed("n:" + to, CFG.notifyPerHour, 3600e3))) return out(429, { error: "Too many SMS to this number. Try later." });
      if (!smsReady && !CFG.demo) return out(503, { error: "SMS is not set up on the server yet." });
      const text = t.text(body.booking);
      if (smsReady) {
        try { await sendSms(to, text, 6 * 3600); }
        catch (e) { log.error(`[sms] ${body.kind} failed for ${mask(to)}:`, e.message); return out(502, { error: "We couldn't send the SMS right now." }); }
      }
      await noteSend("n:" + to, 3600e3);
      log.log(`[sms] ${body.kind} ${body.booking.id} sent to ${mask(to)}${smsReady ? "" : " (demo, not sent)"}`);
      return out(200, { ok: true, ...(smsReady ? {} : { demoText: text }) });
    }

    const phone = cleanPhone(body.phone);
    if (!validPhone(phone)) return out(400, { error: "Enter a valid 10-digit Indian mobile number." });

    if (path === "/api/otp/send") {
      if (!smsReady && !CFG.demo) return out(503, { error: "SMS is not set up on the server yet." });
      const prev = await store.get("otp:" + phone);
      if (prev && Date.now() - prev.sentAt < CFG.resendSec * 1000)
        return out(429, { error: `Please wait ${Math.ceil((prev.sentAt + CFG.resendSec * 1000 - Date.now()) / 1000)} seconds before asking for a new OTP.` });
      if (!(await allowed("p:" + phone, CFG.maxPerHour, 3600e3)) || !(await allowed("i:" + ip, CFG.maxPerHour * 4, 3600e3)))
        return out(429, { error: "Too many OTP requests. Please try again in an hour." });

      const code = String(crypto.randomInt(0, 10 ** CFG.otpLength)).padStart(CFG.otpLength, "0");
      let text = `${code} is your ${CFG.brand} login OTP. Valid for ${Math.round(CFG.otpTtlSec / 60)} minutes. Do not share it with anyone.`;
      if (CFG.webOtpDomain) text += `\n\n@${CFG.webOtpDomain} #${code}`;
      if (smsReady) {
        try { await sendSms(phone, text); }
        catch (e) { log.error(`[otp] send failed for ${mask(phone)}:`, e.message); return out(502, { error: "We couldn't send the SMS right now. Please try again in a minute." }); }
      }
      await store.set("otp:" + phone, { hash: hashOtp(phone, code), exp: Date.now() + CFG.otpTtlSec * 1000, tries: 0, sentAt: Date.now() }, CFG.otpTtlSec * 1000);
      await noteSend("p:" + phone, 3600e3); await noteSend("i:" + ip, 3600e3);
      log.log(`[otp] sent to ${mask(phone)}${smsReady ? "" : " (demo, not sent)"}`);
      return out(200, { ok: true, resendSeconds: CFG.resendSec, ...(smsReady ? {} : { demoCode: code }) });
    }

    if (path === "/api/otp/verify") {
      const code = String(body.code || "");
      const o = await store.get("otp:" + phone);
      if (!o) return out(400, { error: "Please request an OTP first.", reason: "none" });
      if (Date.now() > o.exp) { await store.del("otp:" + phone); return out(400, { error: "This OTP has expired. Tap Resend.", reason: "expired" }); }
      if (o.tries >= CFG.maxTries) return out(429, { error: "Too many attempts. Tap Resend for a new OTP.", reason: "locked" });
      if (!/^\d+$/.test(code) || !safeEq(hashOtp(phone, code), o.hash)) {
        o.tries++; await store.set("otp:" + phone, o, Math.max(1000, o.exp - Date.now()));
        return out(400, { error: "That OTP is not correct. Try again.", reason: "wrong" });
      }
      await store.del("otp:" + phone);
      return out(200, { ok: true, token: makeToken({ phone }) });
    }
    return out(404, { error: "Not found" });
  }

  return { CFG, smsReady, ephemeralSecret, handle };
}

module.exports = { createApi, memoryStore, readConfig };
