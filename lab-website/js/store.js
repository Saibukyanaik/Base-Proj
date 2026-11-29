/* ==========================================================================
   DATA LAYER
   Everything is saved in the browser (localStorage) so the site works with no
   server. For a live launch, replace these functions with calls to your backend
   (see README.md) – the rest of the site only talks to window.DB.
   ========================================================================== */
(function () {
  const P = "labsetu.";
  const read = (k, d) => { try { const v = localStorage.getItem(P + k); return v == null ? d : JSON.parse(v); } catch { return d; } };
  const write = (k, v) => {
    try { localStorage.setItem(P + k, JSON.stringify(v)); return true; }
    catch (e) { console.warn("Storage full or blocked", e); return false; }
  };
  const changed = (what) => window.dispatchEvent(new CustomEvent("db-change", { detail: what }));
  const rand = (n) => Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join("");

  const DB = {
    prefix: P,

    /* ---------- users (keyed by phone) ---------- */
    users: () => read("users", {}),
    getUser: (phone) => read("users", {})[phone] || null,
    saveUser(user) {
      const all = read("users", {});
      all[user.phone] = { ...(all[user.phone] || {}), ...user, updatedAt: Date.now() };
      write("users", all); changed("users");
      return all[user.phone];
    },
    usernameTaken(username, phone) {
      const u = String(username || "").toLowerCase();
      return Object.values(read("users", {})).some(x => x.phone !== phone && String(x.username || "").toLowerCase() === u);
    },

    /* ---------- session ---------- */
    session: () => read("session", null),
    setSession(phone) { write("session", phone); },
    clearSession() { try { localStorage.removeItem(P + "session"); } catch {} },
    /* login token from the server (when OTP is sent by real SMS) – send it with future API calls */
    token: () => read("token", null),
    setToken(t) { if (t) write("token", t); else try { localStorage.removeItem(P + "token"); } catch {} },

    /* ---------- OTP (demo: generated in the browser; production: sent by SMS from the server) ---------- */
    createOtp(phone) {
      const code = rand(window.LAB_CONFIG.otpLength);
      write("otp", { phone, code, exp: Date.now() + window.LAB_CONFIG.otpValidMinutes * 60000, tries: 0 });
      return code;
    },
    verifyOtp(phone, code) {
      const o = read("otp", null);
      if (!o || o.phone !== phone) return "none";
      if (Date.now() > o.exp) return "expired";
      if (o.tries >= 5) return "locked";
      if (o.code !== code) { o.tries++; write("otp", o); return "wrong"; }
      try { localStorage.removeItem(P + "otp"); } catch {}
      return "ok";
    },

    /* ---------- cart ---------- */
    cart: (phone) => read("cart." + phone, []),
    setCart(phone, ids) { write("cart." + phone, ids); changed("cart"); },

    /* ---------- bookings ---------- */
    bookings: () => read("bookings", []),
    bookingsFor: (phone) => read("bookings", []).filter(b => b.phone === phone).sort((a, b) => b.createdAt - a.createdAt),
    getBooking: (id) => read("bookings", []).find(b => b.id === id) || null,
    addBooking(b) {
      const d = new Date();
      b.id = "LS" + String(d.getFullYear()).slice(2) + String(d.getMonth() + 1).padStart(2, "0") + String(d.getDate()).padStart(2, "0") + "-" + rand(4);
      b.visitCode = rand(4);
      const all = read("bookings", []); all.push(b); write("bookings", all);
      DB.pushLabFeed({ type: "new", bookingId: b.id });
      changed("bookings");
      return b;
    },
    updateBooking(id, patch) {
      const all = read("bookings", []);
      const i = all.findIndex(b => b.id === id);
      if (i < 0) return null;
      all[i] = { ...all[i], ...patch, updatedAt: Date.now() };
      if (!write("bookings", all)) return null;
      changed("bookings");
      return all[i];
    },

    /* ---------- notifications (what the patient receives by SMS / in-app) ---------- */
    notes: (phone) => read("notes." + phone, []),
    notify(phone, title, body, kind = "info") {
      const list = read("notes." + phone, []);
      list.unshift({ id: Date.now() + rand(3), title, body, kind, at: Date.now(), read: false });
      write("notes." + phone, list.slice(0, 60)); changed("notes");
    },
    markNotesRead(phone) {
      write("notes." + phone, read("notes." + phone, []).map(n => ({ ...n, read: true }))); changed("notes");
    },

    /* ---------- lab feed (what the partner lab sees live) ---------- */
    labFeed: () => read("labfeed", []),
    pushLabFeed(item) {
      const f = read("labfeed", []); f.unshift({ ...item, at: Date.now() }); write("labfeed", f.slice(0, 100));
    },

    /* ---------- personal report locker (patient uploads old reports) ---------- */
    docs: (phone) => read("docs." + phone, []),
    addDoc(phone, doc) {
      const list = read("docs." + phone, []); list.unshift({ id: Date.now() + rand(3), ...doc, at: Date.now() });
      const ok = write("docs." + phone, list); if (ok) changed("docs"); return ok;
    },
    removeDoc(phone, id) { write("docs." + phone, read("docs." + phone, []).filter(d => d.id !== id)); changed("docs"); },
  };

  window.DB = DB;
})();
