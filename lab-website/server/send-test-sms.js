/* Send one test SMS through SMS Gateway for Android and show what happens to it.
   Usage:   node server/send-test-sms.js 98XXXXXXXX
   Uses the same settings as the website (server/.env). */
"use strict";
const fs = require("fs");
const path = require("path");

try {
  for (const line of fs.readFileSync(path.join(__dirname, ".env"), "utf8").split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, "$2");
  }
} catch { console.log("Note: server/.env not found – using environment variables only."); }

const url = (process.env.SMSGATE_URL || "https://api.sms-gate.app/3rdparty/v1").replace(/\/+$/, "");
const user = process.env.SMSGATE_USERNAME, pass = process.env.SMSGATE_PASSWORD;
const phone = String(process.argv[2] || "").replace(/\D/g, "").replace(/^91(?=\d{10}$)/, "");

if (!user || !pass) { console.log("✖ SMSGATE_USERNAME / SMSGATE_PASSWORD are empty in server/.env. Copy them from the SMS Gateway app (Cloud Server section)."); process.exit(1); }
if (!/^[6-9]\d{9}$/.test(phone)) { console.log("Usage: node server/send-test-sms.js 98XXXXXXXX   (your 10 digit mobile number)"); process.exit(1); }

const auth = "Basic " + Buffer.from(user + ":" + pass).toString("base64");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

(async () => {
  console.log(`Sending a test SMS to +91${phone} via ${url} …`);
  let res;
  try {
    res = await fetch(url + "/messages", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: auth },
      body: JSON.stringify({ textMessage: { text: "LabSetu test SMS: your SMS gateway is working." }, phoneNumbers: ["+91" + phone], priority: 100, withDeliveryReport: true, ttl: 600 }),
      signal: AbortSignal.timeout(20000),
    });
  } catch (e) {
    console.log("✖ Could not reach the gateway:", e.cause?.code || e.message);
    console.log(url.includes("sms-gate.app") ? "  Check this computer's internet connection." : "  Local mode: is the phone on the same Wi-Fi, the app's Local Server on, and the IP in SMSGATE_URL correct?");
    process.exit(1);
  }
  const body = await res.json().catch(() => ({}));
  if (res.status === 401) { console.log("✖ Wrong username or password (401). Copy them again from the app's Cloud Server section – they change if you re-register the phone."); process.exit(1); }
  if (!res.ok) { console.log(`✖ Gateway answered ${res.status}:`, JSON.stringify(body)); process.exit(1); }
  console.log(`✔ Accepted by the gateway (message ${body.id}). Watching its progress…`);

  let last = "";
  for (let i = 0; i < 20; i++) {
    await sleep(3000);
    const r = await fetch(url + "/messages/" + encodeURIComponent(body.id), { headers: { Authorization: auth } }).catch(() => null);
    if (!r || !r.ok) continue;
    const m = await r.json().catch(() => ({}));
    const rec = (m.recipients || [])[0] || {};
    const state = rec.state || m.state;
    if (state !== last) { console.log("  state:", state, rec.error ? "– " + rec.error : ""); last = state; }
    if (state === "Delivered") { console.log("✔ Delivered! Check your phone. The website will send OTPs the same way."); return; }
    if (state === "Failed") { console.log("✖ The phone tried but failed:", rec.error || "unknown error", "\n  Check the SIM has balance/SMS pack, SMS permission is allowed, and the right SIM is chosen (SMSGATE_SIM)."); process.exit(1); }
  }
  if (last === "Sent") console.log("✔ Sent by the phone (no delivery report yet). Check your phone.");
  else console.log(`… Still "${last || "Pending"}" after 60 s. The phone hasn't picked it up:\n  open the SMS Gateway app, make sure the service is started and the phone has internet,\n  and turn off battery optimisation for the app.`);
})();
