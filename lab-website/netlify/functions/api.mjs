// Netlify version of the LabSetu API (login OTP + booking/report SMS via SMS Gateway for Android).
// Same logic as server/server.js (shared in server/api-core.js); state is kept in Netlify Blobs.
import { getStore } from "@netlify/blobs";
import { createHash } from "node:crypto";
import core from "../../server/api-core.js";

// Key/value store on Netlify Blobs. Keys are hashed so phone numbers aren't stored in plain text.
// Blobs never expire on their own, so each entry carries its expiry and is dropped when read late.
export function blobStore(store) {
  const key = (k) => createHash("sha256").update(k).digest("hex");
  return {
    async get(k) {
      const e = await store.getWithMetadata(key(k), { type: "json" });
      if (e === null) return null;
      if (e.metadata?.exp && e.metadata.exp < Date.now()) { await store.delete(key(k)); return null; }
      return e.data;
    },
    async set(k, val, ttlMs) { await store.setJSON(key(k), val, { metadata: { exp: ttlMs ? Date.now() + ttlMs : 0 } }); },
    async del(k) { await store.delete(key(k)); },
  };
}

export function makeHandler(api) {
  return async (req, context) => {
    const url = new URL(req.url);
    const headers = { "Cache-Control": "no-store" };
    if (!(process.env.OTP_SECRET || "").trim() && url.pathname !== "/api/config")
      return Response.json({ error: "Server setup incomplete: add OTP_SECRET in Netlify environment variables." }, { status: 503, headers });
    let body = null;
    if (req.method === "POST") {
      const text = await req.text();
      if (text.length > 10000) return Response.json({ error: "Request too large" }, { status: 413, headers });
      try { body = JSON.parse(text || "{}"); } catch { body = null; }
    }
    try {
      const r = await api.handle({ method: req.method, path: url.pathname, auth: req.headers.get("authorization") || "", ip: context?.ip || "", body });
      return Response.json(r.body, { status: r.status, headers });
    } catch (e) {
      console.error(e);
      return Response.json({ error: "Server error" }, { status: 500, headers });
    }
  };
}

let handler;
export default (req, context) => {
  // created on first request so the Blobs store and env vars are available
  handler ??= makeHandler(core.createApi({ env: process.env, store: blobStore(getStore({ name: "labsetu-state", consistency: "strong" })) }));
  return handler(req, context);
};

export const config = {
  path: "/api/*",
  // extra protection against OTP / PIN guessing: at most 30 API calls per minute from one visitor
  rateLimit: { windowLimit: 30, windowSize: 60, aggregateBy: ["ip", "domain"] },
};
