/* ==========================================================================
   LabSetu – patient website
   Pages (hash routes): #home #services #tests #bookings #reports
                        #profile #notifications #gallery #contact
   ========================================================================== */
(function () {
  const C = window.LAB_CONFIG, TESTS = window.LAB_TESTS, CATS = window.LAB_CATEGORIES;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const isPh = (v) => /\{\{.*\}\}/.test(String(v || ""));   // text in {{ }} is a placeholder the owner must replace
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
  const testById = (id) => TESTS.find((t) => t.id === id);
  const catName = (id) => (CATS.find((c) => c.id === id) || {}).name || id;
  const initials = (n) => String(n || "?").trim().split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase() || "?";
  const fmtPhone = (p) => "+91 " + String(p).replace(/(\d{5})(\d{5})/, "$1 $2");
  const fmtTime = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  const fmtDay = (d) => {
    const x = new Date(d), t = new Date(); t.setHours(0, 0, 0, 0);
    const diff = Math.round((new Date(x).setHours(0, 0, 0, 0) - t) / 864e5);
    if (diff === 0) return "Today";
    if (diff === 1) return "Tomorrow";
    if (diff === -1) return "Yesterday";
    return x.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  };
  const fmtWhen = (d) => `${fmtDay(d)}, ${fmtTime(d)}`;
  const ago = (t) => {
    const s = Math.round((Date.now() - t) / 1000);
    if (s < 60) return "just now";
    if (s < 3600) return Math.floor(s / 60) + " min ago";
    if (s < 86400) return Math.floor(s / 3600) + " h ago";
    return fmtWhen(t);
  };
  const dur = (ms) => {
    if (ms <= 0) return "now";
    const m = Math.ceil(ms / 60000), h = Math.floor(m / 60);
    return h ? `${h}h ${String(m % 60).padStart(2, "0")}m` : `${m} min`;
  };
  const catIcon = { packages: "spark", diabetes: "drop", blood: "drop", heart: "pulse", liver: "flask", kidney: "flask", thyroid: "pulse", vitamins: "spark", fever: "bolt", urine: "flask" };
  const catTone = { packages: "tone-coral", diabetes: "tone-amber", blood: "tone-coral", heart: "tone-violet", liver: "tone-mint", kidney: "tone-deep", thyroid: "tone-violet", vitamins: "tone-amber", fever: "tone-coral", urine: "tone-mint" };

  const state = { user: null, filter: "all", q: "", bookTab: "upcoming", seenNotes: new Set() };

  /* ---------- tiny UI helpers ---------- */
  function paintIcons(root = document) {
    $$("[data-icon]", root).forEach((el) => { if (!el.firstChild) el.innerHTML = icon(el.dataset.icon); });
    $$("[data-logo]", root).forEach((el) => { if (!el.firstChild) el.innerHTML = LOGO_SVG; });
  }
  function toast(msg, ic = "check") {
    const t = document.createElement("div");
    t.className = "toast"; t.innerHTML = icon(ic) + `<span>${esc(msg)}</span>`;
    $("#toast-stack").appendChild(t);
    setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 2800);
  }
  /* Pretend SMS so the demo can show the OTP / booking messages. Replace with a real SMS gateway on the server. */
  function sms(html, ms = 9000) {
    const s = document.createElement("div");
    s.className = "sms";
    s.innerHTML = `<div class="sms-ic">${icon("chat")}</div><div style="flex:1"><div class="sms-top"><span>Messages · ${esc(C.brand.toUpperCase())}</span><span>now</span></div><p>${html}</p><div class="demo">Demo SMS, shown on screen</div></div>`;
    const kill = () => { s.classList.add("out"); setTimeout(() => s.remove(), 400); };
    s.onclick = kill;
    $("#sms-stack").prepend(s);
    setTimeout(kill, ms);
  }
  function brandHTML() { return esc(C.brand).replace(/(Setu)$/i, "<b>$1</b>"); }

  /* ======================================================================
     LOGIN GATE
     ====================================================================== */
  let gatePhone = "", resendTimer = null;
  function showGate() {
    document.body.style.overflow = "hidden";
    $("#gate").hidden = false;
    gateStep("phone");
    setTimeout(() => $("#phone").focus(), 300);
  }
  function gateStep(name) {
    $$(".gate-step").forEach((s) => s.classList.toggle("is-active", s.id === "gate-" + name));
    $$("[data-err]").forEach((e) => (e.textContent = ""));
  }
  function setErr(k, m) { const e = $(`[data-err="${k}"]`); if (e) e.textContent = m || ""; }

  function buildOtpBoxes() {
    const box = $("#otp-boxes");
    box.innerHTML = Array.from({ length: C.otpLength }, (_, i) => `<input inputmode="numeric" maxlength="1" aria-label="Digit ${i + 1}" autocomplete="${i === 0 ? "one-time-code" : "off"}">`).join("");
    const ins = $$("input", box);
    ins.forEach((inp, i) => {
      inp.addEventListener("input", () => {
        const v = inp.value.replace(/\D/g, "");
        if (v.length > 1) { fillOtp(v); return; }
        inp.value = v; inp.classList.toggle("filled", !!v);
        if (v && ins[i + 1]) ins[i + 1].focus();
        if (ins.every((x) => x.value)) $("#gate-otp").requestSubmit();
      });
      inp.addEventListener("keydown", (e) => {
        if (e.key === "Backspace" && !inp.value && ins[i - 1]) { ins[i - 1].focus(); ins[i - 1].value = ""; ins[i - 1].classList.remove("filled"); }
        if (e.key === "ArrowLeft" && ins[i - 1]) ins[i - 1].focus();
        if (e.key === "ArrowRight" && ins[i + 1]) ins[i + 1].focus();
      });
      inp.addEventListener("paste", (e) => { e.preventDefault(); fillOtp((e.clipboardData.getData("text") || "").replace(/\D/g, "")); });
    });
    function fillOtp(digits) {
      ins.forEach((x, j) => { x.value = digits[j] || ""; x.classList.toggle("filled", !!x.value); });
      (ins.find((x) => !x.value) || ins[ins.length - 1]).focus();
      if (ins.every((x) => x.value)) $("#gate-otp").requestSubmit();
    }
  }
  /* OTP mode: "sms" = real SMS through the server (SMS Gateway for Android),
     "server-demo" = server without SMS credentials, "demo" = no server (file / preview). */
  let otpMode = "demo", verifying = false, webOtpAbort = null;
  const modeReady = (async () => {
    if (location.protocol === "file:") return;
    try {
      const r = await fetch("api/config", { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const j = r.ok ? await r.json() : {};
      if (j.otp === "sms" || j.otp === "server-demo") otpMode = j.otp;
    } catch {}
    const note = $(".demo-note");
    if (otpMode === "sms") note.hidden = true;
    if (otpMode === "server-demo") note.lastChild.textContent = " Server test mode: the OTP is shown on screen. Add your SMS Gateway login on the setup page to send real SMS.";
  })();
  async function postJSON(url, data, token) {
    const headers = { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) };
    const r = await fetch(url, { method: "POST", headers, body: JSON.stringify(data), signal: AbortSignal.timeout(20000) });
    let j = {}; try { j = await r.json(); } catch {}
    return { ...j, ok: r.ok && j.ok !== false };
  }
  /* Booking SMS: real SMS through the server (SMS Gateway for Android) when it's set up,
     otherwise the on-screen demo SMS. The server builds the text; we only send booking facts. */
  async function textPatient(kind, booking, demoHtml) {
    await modeReady;
    if (otpMode === "demo") { if (demoHtml) sms(demoHtml); return; }
    if (!DB.token()) return toast("Log out and in again to get SMS updates", "info");
    try {
      const r = await postJSON("api/notify", { kind, booking }, DB.token());
      if (r.demoText) sms(esc(r.demoText));
      else if (r.ok) toast("SMS sent to " + fmtPhone(state.user.phone), "send");
      else toast(r.error || "Couldn't send the SMS. Your booking is saved.", "info");
    } catch { toast("Couldn't send the SMS. Your booking is saved.", "info"); }
  }
  function startResendTimer(t) {
    const btn = $("#resend");
    btn.disabled = true; btn.innerHTML = `Resend in <span id="resend-t">${t}</span>s`;
    clearInterval(resendTimer);
    resendTimer = setInterval(() => {
      t--;
      if (t <= 0) { clearInterval(resendTimer); btn.disabled = false; btn.textContent = "Resend OTP"; }
      else { const el = $("#resend-t"); if (el) el.textContent = t; }
    }, 1000);
  }
  /* Android Chrome reads the OTP straight from the SMS when it ends with "@your-domain #123456" (WEB_OTP_DOMAIN on the server). */
  function listenWebOtp() {
    if (!("OTPCredential" in window)) return;
    webOtpAbort?.abort(); webOtpAbort = new AbortController();
    navigator.credentials.get({ otp: { transport: ["sms"] }, signal: webOtpAbort.signal }).then((c) => {
      if (!c?.code) return;
      $$("#otp-boxes input").forEach((x, i) => { x.value = c.code[i] || ""; x.classList.toggle("filled", !!x.value); });
      $("#gate-otp").requestSubmit();
    }).catch(() => {});
  }
  /* returns true when the OTP went out; errors are shown under the field named by errKey */
  async function sendOtp(errKey) {
    await modeReady;
    if (otpMode === "demo") {
      const code = DB.createOtp(gatePhone);
      sms(`<b>${code}</b> is your ${esc(C.brand)} login OTP. Valid for ${C.otpValidMinutes} minutes. Do not share it with anyone.`, 14000);
      startResendTimer(30);
      return true;
    }
    try {
      const r = await postJSON("api/otp/send", { phone: gatePhone });
      if (!r.ok) { setErr(errKey, r.error || "We couldn't send the OTP. Please try again."); return false; }
      if (r.demoCode) sms(`<b>${esc(r.demoCode)}</b> is your ${esc(C.brand)} login OTP (server test mode, no SMS sent).`, 14000);
      else toast(`OTP sent by SMS to ${fmtPhone(gatePhone)}`, "send");
      startResendTimer(r.resendSeconds || 30);
      listenWebOtp();
      return true;
    } catch {
      setErr(errKey, "Couldn't reach the server. Check your internet and try again.");
      return false;
    }
  }
  function initGate() {
    $("#phone").addEventListener("input", (e) => { e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10); setErr("phone"); });
    $("#gate-phone").addEventListener("submit", async (e) => {
      e.preventDefault();
      const p = $("#phone").value.trim();
      if (!/^[6-9]\d{9}$/.test(p)) return setErr("phone", "Enter a valid 10 digit Indian mobile number.");
      const btn = $("#gate-phone button[type=submit]");
      if (btn.disabled) return;
      gatePhone = p;
      btn.disabled = true; const label = btn.innerHTML; btn.textContent = "Sending OTP…";
      const sent = await sendOtp("phone");
      btn.disabled = false; btn.innerHTML = label;
      if (!sent) return;
      $("#otp-to").textContent = fmtPhone(p);
      buildOtpBoxes(); gateStep("otp");
      setTimeout(() => $("#otp-boxes input").focus(), 200);
    });
    $("#resend").addEventListener("click", async () => {
      setErr("otp");
      $("#resend").disabled = true;
      if (await sendOtp("otp")) { buildOtpBoxes(); if (otpMode === "demo") toast("New OTP sent"); $("#otp-boxes input").focus(); }
      else $("#resend").disabled = false;
    });
    $("[data-gate-back]").addEventListener("click", () => { clearInterval(resendTimer); webOtpAbort?.abort(); gateStep("phone"); });
    $("#gate-otp").addEventListener("submit", async (e) => {
      e.preventDefault();
      if (verifying) return;
      const code = $$("#otp-boxes input").map((x) => x.value).join("");
      if (code.length < C.otpLength) return setErr("otp", "Enter all " + C.otpLength + " digits.");
      let r;
      if (otpMode === "demo") {
        const v = DB.verifyOtp(gatePhone, code);
        r = { ok: v === "ok", error: { wrong: "That OTP is not correct. Try again.", expired: "This OTP has expired. Tap Resend.", locked: "Too many attempts. Tap Resend for a new OTP.", none: "Please request an OTP first." }[v] };
      } else {
        verifying = true;
        const btn = $("#gate-otp button[type=submit]"); btn.disabled = true; btn.textContent = "Checking…";
        try { r = await postJSON("api/otp/verify", { phone: gatePhone, code }); }
        catch { r = { ok: false, error: "Couldn't reach the server. Check your internet and try again." }; }
        verifying = false; btn.disabled = false; btn.textContent = "Verify & continue";
      }
      if (!r.ok) {
        const box = $("#otp-boxes"); box.classList.remove("shake"); void box.offsetWidth; box.classList.add("shake");
        return setErr("otp", r.error || "That OTP is not correct. Try again.");
      }
      if (r.token) DB.setToken(r.token);
      clearInterval(resendTimer); webOtpAbort?.abort();
      const existing = DB.getUser(gatePhone);
      if (existing && existing.name) return login(gatePhone, false);
      gateStep("name"); setTimeout(() => $("#g-name").focus(), 200);
    });
    $("#gate-name").addEventListener("submit", (e) => {
      e.preventDefault();
      const name = $("#g-name").value.trim().replace(/\s+/g, " ");
      const email = $("#g-email").value.trim();
      if (name.length < 2) return setErr("name", "Please enter your name (at least 2 letters).");
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return setErr("email", "That email doesn’t look right.");
      let base = name.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 14) || "user", username = base, n = 1;
      while (DB.usernameTaken(username, gatePhone)) username = base + (++n);
      DB.saveUser({ phone: gatePhone, name, email, username, createdAt: Date.now(), conditions: [] });
      DB.notify(gatePhone, "Welcome to " + C.brand, "Your account is ready. Complete your profile (blood group, height, weight) so the lab has your details.", "welcome");
      login(gatePhone, true);
    });
  }
  function login(phone, isNew) {
    DB.setSession(phone);
    state.user = DB.getUser(phone);
    state.seenNotes = new Set(DB.notes(phone).map((n) => n.id));
    $("#gate").hidden = true;
    document.body.style.overflow = "";
    // always open the start page right after logging in (no extra history entry)
    try { history.replaceState(null, "", location.pathname + location.search + "#" + (C.startPage || "home")); } catch {}
    enterSite();
    toast(isNew ? `Welcome, ${state.user.name.split(" ")[0]}. Your account is ready.` : `Welcome back, ${state.user.name.split(" ")[0]}.`, "spark");
  }
  function logout() {
    DB.clearSession(); DB.setToken(null); state.user = null;
    $("#account-menu").hidden = true;
    location.hash = "#home";
    $("#phone").value = "";
    showGate();
  }

  /* ======================================================================
     HEADER / CHROME
     ====================================================================== */
  function refreshChrome() {
    const u = state.user; if (!u) return;
    $("#avatar").textContent = initials(u.name);
    $("#menu-avatar").textContent = initials(u.name);
    $("#avatar-name").textContent = u.name.split(" ")[0];
    $("#menu-name").textContent = u.name;
    $("#menu-phone").textContent = "@" + (u.username || "") + " · " + fmtPhone(u.phone);
    const cart = DB.cart(u.phone);
    const cc = $("#cart-count");
    if (cc.textContent !== String(cart.length)) { cc.classList.remove("bump"); void cc.offsetWidth; cc.classList.add("bump"); }
    cc.textContent = cart.length; cc.hidden = !cart.length;
    const unread = DB.notes(u.phone).filter((n) => !n.read).length;
    const nc = $("#note-count"); nc.textContent = unread; nc.hidden = !unread;
  }
  function initChrome() {
    $$("[data-brand]").forEach((e) => (e.innerHTML = brandHTML()));
    $$("[data-tagline]").forEach((e) => (e.textContent = C.tagline));
    $$("[data-partner]").forEach((e) => (e.textContent = C.partnerLab));
    $$("[data-address]").forEach((e) => (e.textContent = C.address));
    $$("[data-hours]").forEach((e) => (e.textContent = `Open daily, ${hourLabel(C.hours.open)} to ${hourLabel(C.hours.close)}`));
    $$("[data-tel]").forEach((e) => { e.textContent = C.phone; if (!isPh(C.phone)) e.href = "tel:" + C.phone.replace(/\s/g, ""); });
    $$("[data-mail]").forEach((e) => { e.textContent = C.email; if (!isPh(C.email)) e.href = "mailto:" + C.email; });
    $("#year").textContent = new Date().getFullYear();
    paintIcons();

    const avatarBtn = $("#avatar-btn"), menu = $("#account-menu");
    avatarBtn.addEventListener("click", (e) => { e.stopPropagation(); menu.hidden = !menu.hidden; avatarBtn.setAttribute("aria-expanded", String(!menu.hidden)); });
    document.addEventListener("click", (e) => { if (!menu.hidden && !menu.contains(e.target)) menu.hidden = true; if (!e.target.closest("#nav a,#burger") && $("#nav").classList.contains("open") && !e.target.closest("#nav")) setNav(false); });
    menu.addEventListener("click", (e) => { if (e.target.closest("a")) menu.hidden = true; });
    $("#burger").addEventListener("click", (e) => { e.stopPropagation(); setNav(!$("#nav").classList.contains("open")); });
    $("#nav").addEventListener("click", (e) => { if (e.target === e.currentTarget) setNav(false); });
    window.addEventListener("scroll", () => $("#topbar").classList.toggle("scrolled", scrollY > 10), { passive: true });
  }
  function setNav(open) {
    const nav = $("#nav"), b = $("#burger");
    nav.classList.toggle("open", open);
    b.classList.toggle("open", open);
    document.body.classList.toggle("nav-open", open);
    b.setAttribute("aria-expanded", String(open));
    b.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  }
  const hourLabel = (h) => (h % 12 || 12) + (h < 12 ? " AM" : " PM");

  /* ======================================================================
     CART
     ====================================================================== */
  const getCart = () => (state.user ? DB.cart(state.user.phone) : []);
  function toggleCart(id, srcEl) {
    if (!state.user) return;
    const cart = getCart(), t = testById(id);
    if (!t) return;
    const has = cart.includes(id);
    let next = has ? cart.filter((x) => x !== id) : [...cart, id];
    // adding a package removes single tests that are already inside it
    if (!has && t.includes) {
      const dupes = next.filter((x) => t.includes.includes(x));
      if (dupes.length) { next = next.filter((x) => !t.includes.includes(x)); toast(`Removed ${dupes.length} test(s) already inside the package`, "info"); }
    }
    DB.setCart(state.user.phone, next);
    if (!has && srcEl) flyToCart(srcEl);
    if (!has) toast(`${t.name} added`, "cart");
    syncAddButtons(); refreshChrome();
    if (!$("#cart").hidden) renderCart();
  }
  function flyToCart(el) {
    const a = el.getBoundingClientRect(), b = $("[data-action='open-cart']").getBoundingClientRect();
    const dot = document.createElement("div"); dot.className = "fly";
    dot.style.left = a.left + a.width / 2 - 8 + "px"; dot.style.top = a.top + a.height / 2 - 8 + "px";
    document.body.appendChild(dot);
    requestAnimationFrame(() => { dot.style.transform = `translate(${b.left + b.width / 2 - a.left - a.width / 2}px, ${b.top + b.height / 2 - a.top - a.height / 2}px) scale(.4)`; dot.style.opacity = ".3"; });
    setTimeout(() => dot.remove(), 750);
  }
  function syncAddButtons() {
    const cart = getCart();
    $$("[data-add]").forEach((b) => {
      const on = cart.includes(b.dataset.add);
      b.classList.toggle("added", on);
      if (b.classList.contains("add-btn")) b.innerHTML = on ? icon("check") + " Added" : icon("cart") + " Add";
      const card = b.closest(".test"); if (card) card.classList.toggle("in-cart", on);
    });
  }
  const cartTotal = (ids) => ids.reduce((s, id) => s + (testById(id)?.price || 0), 0);
  function openCart() { renderCart(); $("#cart").hidden = false; $("#scrim").hidden = false; }
  function closeCart() { $("#cart").hidden = true; $("#scrim").hidden = true; }
  function renderCart() {
    const ids = getCart();
    $("#cart-body").innerHTML = ids.length
      ? ids.map((id, i) => { const t = testById(id); return t ? `
        <div class="line-item" style="animation-delay:${i * 40}ms">
          <span class="li-ic ${catTone[t.cat]}">${icon(catIcon[t.cat] || "flask")}</span>
          <div class="li-main"><b>${esc(t.name)}</b><small>${esc(t.sample)}${t.fasting ? ` · ${t.fasting}h fasting` : ""}</small></div>
          <span class="li-price">${inr(t.price)}</span>
          <button class="icon-btn sm" data-remove="${t.id}" aria-label="Remove">${icon("trash")}</button>
        </div>` : ""; }).join("")
      : `<div class="empty"><div class="e-ic">${icon("cart")}</div><h3>No tests selected</h3><p class="small">Pick a sugar test, blood test or a package to get started.</p><br><a class="btn btn-dark btn-sm" href="#tests" data-action="close-cart">Browse tests</a></div>`;
    $("#cart-foot").innerHTML = ids.length ? `
      <div class="total-row"><span class="muted">${ids.length} test${ids.length > 1 ? "s" : ""}</span><b>${inr(cartTotal(ids))}</b></div>
      <button class="btn btn-primary btn-block" data-action="checkout">Book a lab visit ${icon("arrow")}</button>
      <p class="tiny muted center">Pay now → visit from 2 hours · Pay at lab → visit from 4 hours</p>` : "";
  }

  /* ======================================================================
     SLOTS – paid: earliest = now + 2h, unpaid: earliest = now + 4h
     ====================================================================== */
  function slotPlan(paid, now = new Date()) {
    const earliest = new Date(now.getTime() + (paid ? C.paidLeadHours : C.unpaidLeadHours) * 3600e3);
    const days = [];
    for (let d = 0; d < 7 && days.length < 4; d++) {
      const day = new Date(now); day.setHours(0, 0, 0, 0); day.setDate(day.getDate() + d);
      const slots = [];
      for (let m = C.hours.open * 60; m <= C.hours.close * 60 - C.slotMinutes; m += C.slotMinutes) {
        const s = new Date(day); s.setMinutes(m);
        if (s >= earliest) slots.push(s.getTime());
      }
      if (slots.length) days.push({ day: day.getTime(), slots });
    }
    return { earliest: earliest.getTime(), days, first: days[0]?.slots[0] };
  }
  const reportHoursFor = (ids) => Math.max(C.reportHours, ...ids.map((id) => testById(id)?.reportHours || 0));
  const needsFasting = (ids) => Math.max(0, ...ids.map((id) => testById(id)?.fasting || 0));

  /* ======================================================================
     CHECKOUT (modal, 4 steps)
     ====================================================================== */
  let co = null;
  function openModal(html) { $("#modal-card").innerHTML = html; $("#modal").hidden = false; document.body.style.overflow = "hidden"; }
  function closeModal() { $("#modal").hidden = true; document.body.style.overflow = ""; co = null; }
  function askConfirm(title, text, okLabel, onOk) {
    openModal(`<div class="m-head"><h3>${esc(title)}</h3><button class="icon-btn" data-action="close-modal" aria-label="Close">${icon("x")}</button></div>
      <div class="m-body"><p class="muted">${esc(text)}</p><div class="m-actions"><button class="btn btn-ghost" data-action="close-modal">Keep it</button><button class="btn btn-primary" id="confirm-ok">${esc(okLabel)}</button></div></div>`);
    $("#confirm-ok").addEventListener("click", () => { closeModal(); onOk(); });
  }
  function startCheckout() {
    const ids = getCart();
    if (!ids.length) { toast("Add a test first", "info"); location.hash = "#tests"; return; }
    closeCart();
    co = { step: 1, ids, paid: null, dayIdx: 0, slot: null, method: "upi" };
    renderCheckout();
  }
  function renderCheckout() {
    if (!co) return;
    const u = state.user, total = cartTotal(co.ids);
    const steps = co.paid === false ? 3 : 4;
    const stepNo = co.step === "done" ? steps : co.step;
    const prog = `<div class="progress">${Array.from({ length: steps }, (_, i) => `<i class="${i < stepNo ? "done" : ""}"></i>`).join("")}</div>`;
    const head = (t) => `${prog}<div class="m-head"><h3>${t}</h3><button class="icon-btn" data-action="close-modal" aria-label="Close">${icon("x")}</button></div>`;
    let html = "";

    if (co.step === 1) {
      const p = slotPlan(true), q = slotPlan(false);
      html = head("How would you like to pay?") + `<div class="m-body">
        <div class="summary-box">
          ${co.ids.map((id) => `<div class="row"><span>${esc(testById(id).name)}</span><b>${inr(testById(id).price)}</b></div>`).join("")}
          <hr><div class="row"><span>Patient</span><b>${esc(u.name)} · ${fmtPhone(u.phone)}</b></div>
          <div class="row"><span>Total</span><b style="font-size:1.2rem">${inr(total)}</b></div>
        </div>
        <div class="opt-grid">
          <button class="opt ${co.paid === true ? "sel" : ""}" data-pay="1">
            <span class="o-badge">Faster</span>
            <span class="o-ic tone-coral">${icon("bolt")}</span>
            <b>Continue with payment</b>
            <small>Pay ${inr(total)} online now. Visit the lab from</small>
            <span class="o-time">${p.first ? fmtWhen(p.first) : "No slots"}</span>
            <small>Earliest: ${C.paidLeadHours} hours after booking</small>
          </button>
          <button class="opt ${co.paid === false ? "sel" : ""}" data-pay="0">
            <span class="o-ic tone-deep">${icon("wallet")}</span>
            <b>Continue without payment</b>
            <small>Pay ${inr(total)} at the lab counter. Visit from</small>
            <span class="o-time">${q.first ? fmtWhen(q.first) : "No slots"}</span>
            <small>Earliest: ${C.unpaidLeadHours} hours after booking</small>
          </button>
        </div>
        <div class="note">${icon("clock")}<span>Your report is ready within <b>${reportHoursFor(co.ids)} hours</b> of giving the sample. We’ll send you an SMS when it’s ready.</span></div>
        <div class="m-actions"><button class="btn btn-ghost" data-action="close-modal">Cancel</button><button class="btn btn-primary" data-co-next ${co.paid === null ? "disabled" : ""}>Choose a time ${icon("arrow")}</button></div>
      </div>`;
    }

    if (co.step === 2) {
      const plan = slotPlan(co.paid);
      co.plan = plan;
      if (co.dayIdx >= plan.days.length) co.dayIdx = 0;
      if (!co.slot || co.slot < plan.earliest) co.slot = plan.first;
      const day = plan.days[co.dayIdx];
      const fast = needsFasting(co.ids);
      html = head("Pick your lab visit time") + `<div class="m-body">
        <div class="note">${icon("info")}<span>${co.paid ? "Paid online" : "Pay at lab"}: the earliest you can visit is <b>${fmtWhen(plan.earliest)}</b> (${co.paid ? C.paidLeadHours : C.unpaidLeadHours} hours from now). Lab hours: ${hourLabel(C.hours.open)} to ${hourLabel(C.hours.close)}.</span></div>
        ${fast ? `<div class="note warn">${icon("drop")}<span>Some tests need <b>${fast} hours of fasting</b> (water is fine). A morning slot ☀ is best.</span></div>` : ""}
        <div class="day-tabs">${plan.days.map((d, i) => `<button class="day-tab ${i === co.dayIdx ? "on" : ""}" data-day="${i}">${fmtDay(d.day)}<small>${new Date(d.day).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</small></button>`).join("")}</div>
        <div class="slots">${day ? day.slots.map((s) => `<button class="slot ${s === co.slot ? "on" : ""} ${new Date(s).getHours() < 10 ? "morning" : ""}" data-slot="${s}">${fmtTime(s)}</button>`).join("") : "<p>No slots available.</p>"}</div>
        <div class="m-actions"><button class="btn btn-ghost" data-co-back>${icon("back")} Back</button><button class="btn btn-primary" data-co-next ${co.slot ? "" : "disabled"}>${co.paid ? "Continue to payment" : "Confirm booking"} ${icon("arrow")}</button></div>
      </div>`;
    }

    if (co.step === 3 && co.paid) {
      const m = co.method;
      const methods = [["upi", "qr", "UPI", "Any UPI app or scan a QR code"], ["card", "card", "Debit / Credit card", "Visa, Mastercard, RuPay"], ["netbanking", "bank", "Net banking", "All major Indian banks"]];
      html = head("Payment") + `<div class="m-body">
        <div class="summary-box">
          <div class="row"><span>Visit</span><b>${fmtWhen(co.slot)}</b></div>
          <div class="row"><span>Tests</span><b>${co.ids.length}</b></div>
          <hr><div class="row"><span>Amount to pay</span><b style="font-size:1.3rem">${inr(total)}</b></div>
        </div>
        <div class="pay-methods">${methods.map(([id, ic, t, s]) => `<button class="pm ${m === id ? "sel" : ""}" data-method="${id}"><span class="pm-ic">${icon(ic)}</span><span><b>${t}</b><small>${s}</small></span><span class="radio"></span></button>`).join("")}</div>
        <div class="note warn">${icon("lock")}<span>Demo payment: no money is taken. Connect a payment gateway (e.g. Razorpay) for real payments; card/UPI details are then entered on the gateway’s secure page.</span></div>
        <div class="m-actions"><button class="btn btn-ghost" data-co-back>${icon("back")} Back</button><button class="btn btn-primary" data-co-pay>${icon("lock")} Pay ${inr(total)}</button></div>
      </div>`;
    }

    if (co.step === "paying") {
      html = head("Processing payment…") + `<div class="m-body"><div class="skeleton" role="status" aria-label="Processing payment"><span class="sk-title"></span><span class="sk-box"></span><span></span><span class="sk-short"></span></div><p class="muted center">Please don’t close this window.</p></div>`;
    }

    if (co.step === "done") {
      const b = co.booking;
      html = `${prog}<div class="confetti" id="confetti"></div><div class="m-body success">
        <svg class="check-anim" viewBox="0 0 92 92"><circle cx="46" cy="46" r="42"/><path d="M28 47l12 12 24-26"/></svg>
        <h3>You’re booked</h3>
        <p class="muted">Booking <b>${b.id}</b> · ${b.paid ? "Paid " + inr(b.total) : "Pay " + inr(b.total) + " at the lab"}</p>
        <div class="summary-box" style="text-align:left">
          <div class="row"><span>Visit the lab</span><b>${fmtWhen(b.slot)}</b></div>
          <div class="row"><span>Where</span><b>${esc(C.partnerLab)}</b></div>
          <div class="row"><span>Report expected</span><b>by ${fmtWhen(b.slot + b.reportHours * 3600e3)}</b></div>
          <div class="row"><span>Report time</span><b>within ${b.reportHours} h of sample</b></div>
        </div>
        <p class="small muted">Show this visit code at the lab counter (also sent by SMS):</p>
        <div class="code-box">${b.visitCode.split("").map((d) => `<span>${d}</span>`).join("")}</div>
        <div class="m-actions" style="justify-content:center">
          <button class="btn btn-ghost" data-ics="${b.id}">${icon("calendar")} Add to calendar</button>
          <a class="btn btn-dark" href="#bookings" data-action="close-modal">View my bookings ${icon("arrow")}</a>
        </div>
      </div>`;
    }
    openModal(html);
    if (co.step === "done") confetti();
  }
  function confetti() {
    const box = $("#confetti"); if (!box) return;
    const colors = ["#e2553f", "#7fe0c8", "#f3a93a", "#6b5bd2", "#0d3b3a"];
    box.innerHTML = Array.from({ length: 50 }, () => `<i style="left:${Math.random() * 100}%;background:${colors[(Math.random() * colors.length) | 0]};animation-delay:${Math.random() * .5}s;animation-duration:${1.4 + Math.random()}s"></i>`).join("");
  }
  function finishBooking() {
    const u = state.user, now = Date.now();
    // re-check the slot is still allowed (user may have waited on the screen)
    const plan = slotPlan(co.paid);
    if (co.slot < plan.earliest) { co.slot = plan.first; co.step = 2; toast("That time has passed. Please pick another time.", "clock"); return renderCheckout(); }
    const rh = reportHoursFor(co.ids);
    const b = DB.addBooking({
      phone: u.phone, name: u.name, tests: co.ids, total: cartTotal(co.ids),
      paid: !!co.paid, payMethod: co.paid ? co.method : "at-lab", paidAt: co.paid ? now : null,
      createdAt: now, earliest: plan.earliest, slot: co.slot, reportHours: rh, status: "scheduled",
    });
    DB.setCart(u.phone, []);
    const msg = `Booking ${b.id} confirmed. Visit ${C.partnerLab} on ${fmtWhen(b.slot)}. Your visit code is ${b.visitCode}. ${b.paid ? "Payment received: " + inr(b.total) : "Please pay " + inr(b.total) + " at the lab"}.`;
    DB.notify(u.phone, "Booking confirmed", msg, "booking");
    state.seenNotes = new Set(DB.notes(u.phone).map((n) => n.id));
    textPatient("booking", { id: b.id, slot: b.slot, visitCode: b.visitCode, total: b.total, paid: b.paid },
      `Booking <b>${b.id}</b> confirmed for ${esc(fmtWhen(b.slot))}. Visit code: <b>${b.visitCode}</b>. Report within ${rh} h of sample.`);
    co.booking = b; co.step = "done";
    renderCheckout(); refreshChrome();
  }
  function downloadICS(id) {
    const b = DB.getBooking(id); if (!b) return;
    const f = (t) => new Date(t).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
    const ics = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//" + C.brand + "//EN", "BEGIN:VEVENT", "UID:" + b.id + "@" + C.brand.toLowerCase(),
      "DTSTAMP:" + f(Date.now()), "DTSTART:" + f(b.slot), "DTEND:" + f(b.slot + 30 * 60000),
      "SUMMARY:Lab test visit (" + b.id + ")", "LOCATION:" + C.partnerLab + ", " + C.address.replace(/,/g, "\\,"),
      "DESCRIPTION:Tests: " + b.tests.map((x) => testById(x)?.name).join("; ") + ". Visit code " + b.visitCode + ".",
      "BEGIN:VALARM", "TRIGGER:-PT30M", "ACTION:DISPLAY", "DESCRIPTION:Lab visit in 30 minutes", "END:VALARM", "END:VEVENT", "END:VCALENDAR"].join("\r\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([ics], { type: "text/calendar" }));
    a.download = b.id + ".ics"; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  /* ======================================================================
     PAGES
     ====================================================================== */
  const testCard = (t, i = 0) => {
    const mrp = t.includes ? t.includes.reduce((s, id) => s + (testById(id)?.price || 0), 0) : 0;
    return `<article class="test reveal" style="--i:${i % 8}">
      ${mrp > t.price ? `<span class="save-tag">Save ${inr(mrp - t.price)}</span>` : ""}
      <div class="t-top"><span class="t-cat">${esc(catName(t.cat))}</span></div>
      <h3>${esc(t.name)}</h3>
      <p>${esc(t.desc)}</p>
      ${t.includes ? `<div class="includes">${t.includes.map((id) => `<span>${esc(testById(id)?.name.replace(/\s*\(.*\)/, ""))}</span>`).join("")}</div>` : ""}
      <div class="meta">
        <span class="pill">${icon("drop")} ${esc(t.sample)}</span>
        ${t.fasting ? `<span class="pill fast">${icon("clock")} ${t.fasting}h fasting</span>` : `<span class="pill ok">${icon("check")} No fasting</span>`}
        <span class="pill vio">${icon("file")} Report ${t.reportHours || C.reportHours}h</span>
      </div>
      <div class="t-foot"><span class="price">${inr(t.price)}${mrp > t.price ? `<s>${inr(mrp)}</s>` : ""}</span><button class="add-btn" data-add="${t.id}">${icon("cart")} Add</button></div>
    </article>`;
  };

  function pageHome() {
    const u = state.user, first = u.name.split(" ")[0];
    const hr = new Date().getHours();
    const greet = hr < 12 ? "Good morning" : hr < 17 ? "Good afternoon" : "Good evening";
    const missing = ["bloodGroup", "height", "weight", "email"].filter((k) => !u[k]);
    const pop = TESTS.filter((t) => t.popular && t.cat !== "packages").slice(0, 8);
    const pkgs = TESTS.filter((t) => t.cat === "packages");
    const next = DB.bookingsFor(u.phone).filter((b) => b.status !== "cancelled" && b.status !== "ready").sort((a, b) => a.slot - b.slot)[0];
    const marquee = TESTS.slice(0, 18).map((t) => `<span>${esc(t.name.replace(/\s*\(.*\)/, ""))}</span>`).join("");
    const pb = C.promoBanner;
    return `
    ${pb && pb.src ? `<section class="promo wrap">
      <a class="promo-card" href="${esc(pb.link || "#tests")}" aria-label="${esc(pb.alt)}">
        <img src="${esc(pb.src)}" alt="${esc(pb.alt)}" width="${+pb.width || 1640}" height="${+pb.height || 924}" fetchpriority="high" data-parallax="0.06" data-parallax-max="14" onerror="this.closest('.promo').remove()">
      </a>
    </section>` : ""}
    <section class="hero">
      <div class="blob b1"></div><div class="blob b2"></div>
      <div class="wrap hero-grid">
        <div>
          <div class="hello"><span class="wave">👋</span> ${greet}, ${esc(first)} · ${esc(C.city)}</div>
          <h1><span class="line"><span>Lab tests,</span></span><span class="line"><span><em>booked in a tap.</em></span></span><span class="line"><span>Reports in 2 hours.</span></span></h1>
          <p class="hero-lead">Sugar tests, blood tests, thyroid checks and full body packages at our partner lab in ${esc(C.city)}. Choose your tests, pick a time, visit the lab, and get your report on your phone.</p>
          <div class="hero-cta">
            <a class="btn btn-primary" href="#tests">Book a test ${icon("arrow")}</a>
          </div>
          <div class="hero-stats">
            <div><b data-count="${TESTS.length}">0</b><span>tests & packages</span></div>
            <div><b data-count="2">0</b><span>hours to report</span></div>
            <div><b>${hourLabel(C.hours.open).replace(" ", "")}</b><span>opens daily</span></div>
          </div>
          ${missing.length ? `<div class="banner">${icon("user")}<p>Complete your profile (${missing.map((m) => ({ bloodGroup: "blood group", height: "height", weight: "weight", email: "email" }[m])).join(", ")}) so the lab has your details.</p><a class="btn btn-dark btn-sm" href="#profile">Complete profile</a></div>` : ""}
          ${next ? `<div class="banner" style="background:var(--mint-soft);border-color:rgba(111,211,189,.3)">${icon("calendar")}<p>Next visit: <b>${fmtWhen(next.slot)}</b> · code <b>${next.visitCode}</b> · ${esc(next.status === "collected" ? "report being prepared" : "booked")}</p><a class="btn btn-dark btn-sm" href="#bookings">View</a></div>` : ""}
        </div>
        <div class="hero-art" aria-hidden="true" data-parallax="-0.12" data-parallax-max="70">
          <div class="orb-ring r2"></div><div class="orb-ring"></div>
          <div class="orb">
            <svg class="tube" viewBox="0 0 120 300">
              <defs>
                <clipPath id="tube-clip"><path d="M30 20h60v220a30 30 0 0 1-60 0z"/></clipPath>
              </defs>
              <g clip-path="url(#tube-clip)">
                <rect x="0" y="0" width="120" height="300" fill="rgba(255,255,255,.14)"/>
                <path class="wave2" d="M0 128 q15 -10 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V300 H0z" fill="#ff9c80"/>
                <path class="wave1" d="M0 120 q15 -10 30 0 t30 0 t30 0 t30 0 t30 0 t30 0 V300 H0z" fill="#E2553F"/>
                <circle class="bub" cx="52" cy="240" r="4" fill="rgba(255,255,255,.6)"/>
                <circle class="bub" cx="70" cy="250" r="3" fill="rgba(255,255,255,.6)"/>
                <circle class="bub" cx="60" cy="230" r="2.5" fill="rgba(255,255,255,.6)"/>
                <rect x="38" y="30" width="6" height="200" rx="3" fill="rgba(255,255,255,.35)"/>
              </g>
              <path d="M30 20h60v220a30 30 0 0 1-60 0z" fill="none" stroke="rgba(255,255,255,.75)" stroke-width="3"/>
              <rect x="22" y="2" width="76" height="26" rx="8" fill="#7fe0c8"/>
              <rect x="22" y="22" width="76" height="6" fill="#5cc4ab"/>
            </svg>
            <svg class="hero-ecg" viewBox="0 0 400 70" preserveAspectRatio="none"><path d="M0 40h120l12-22 16 44 18-56 14 52 10-18h210"/></svg>
          </div>
          <div class="float-card fc1"><span class="fc-ic">${icon("check")}</span><span><b>Report ready</b><small>Sent to your phone</small></span></div>
          <div class="float-card fc2"><span class="fc-ic">${icon("drop")}</span><span><b>Sugar (FBS)</b><small>${inr(testById("fbs").price)} · 10h fasting</small></span></div>
          <div class="float-card fc3"><span class="fc-ic">${icon("clock")}</span><span><b>Next slot</b><small>${slotPlan(true).first ? fmtWhen(slotPlan(true).first) : "Tomorrow"}</small></span></div>
        </div>
      </div>
    </section>

    <div class="marquee"><div class="marquee-track">${marquee}${marquee}</div></div>

    <section class="section" id="how">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">How it works</span><h2>Four steps. <em>No queue.</em></h2></div><p>We are the booking bridge between you and the lab. The lab knows you’re coming before you arrive.</p></div>
        <div class="steps">
          <div class="step reveal" style="--i:0"><div class="s-ic">${icon("search")}</div><h3>Choose your tests</h3><p>Sugar, blood, thyroid or a full package, with prices shown upfront.</p></div>
          <div class="step reveal" style="--i:1"><div class="s-ic">${icon("wallet")}</div><h3>Pay now or at the lab</h3><p>Pay online to visit from 2 hours after booking, or pay at the lab to visit from 4 hours.</p></div>
          <div class="step reveal" style="--i:2"><div class="s-ic">${icon("calendar")}</div><h3>Visit at your slot</h3><p>Show your visit code at the counter. The lab already has your details.</p></div>
          <div class="step reveal" style="--i:3"><div class="s-ic">${icon("file")}</div><h3>Report in 2 hours</h3><p>We SMS you when it’s ready. View and download it here.</p></div>
        </div>
      </div>
    </section>

    <section class="section" id="services" style="padding-top:24px">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">Our services</span><h2>Everything for your <em>lab visit</em></h2></div><p>One account for booking, paying, reminders and keeping all your medical reports safe.</p></div>
        <div class="services">
          <a class="svc feature reveal" href="#tests" style="--i:0">
            <div class="svc-ic">${icon("flask")}</div>
            <h3>Lab tests</h3>
            <p>${TESTS.length - pkgs.length} individual tests and ${pkgs.length} health packages. Blood sugar, CBP, lipid, thyroid, liver, kidney, vitamins, fever panels and more.</p>
            <ul class="mini-list"><li>${icon("check")} Clear prices, no hidden charges</li><li>${icon("check")} Fasting guidance for every test</li><li>${icon("check")} Packages that save you money</li></ul>
            <span class="more">See tests & prices ${icon("arrow")}</span>
          </a>
          <a class="svc reveal" href="#reports" style="--i:1"><div class="svc-ic tone-mint">${icon("file")}</div><h3>Lab reports</h3><p>Reports arrive within 2 hours of sample collection. Download any time.</p><span class="more">My reports ${icon("arrow")}</span></a>
          <a class="svc reveal" href="#tests" style="--i:2"><div class="svc-ic tone-coral">${icon("drop")}</div><h3>Blood sample collection</h3><p>Give your sample at the partner lab at the time you booked.</p><span class="more">Book now ${icon("arrow")}</span></a>
          <a class="svc reveal" href="#bookings" style="--i:3"><div class="svc-ic tone-amber">${icon("clock")}</div><h3>Smart time slots</h3><p>Pick a time that suits you. Morning slots marked for fasting tests.</p><span class="more">My bookings ${icon("arrow")}</span></a>
          <a class="svc reveal" href="#notifications" style="--i:4"><div class="svc-ic tone-violet">${icon("bell")}</div><h3>SMS updates</h3><p>Booking confirmation, visit code and “report ready” alerts.</p><span class="more">Notifications ${icon("arrow")}</span></a>
          <a class="svc reveal" href="#profile" style="--i:5"><div class="svc-ic tone-deep">${icon("shield")}</div><h3>Health profile & locker</h3><p>Blood group, height, weight and conditions, plus a place for old reports.</p><span class="more">My profile ${icon("arrow")}</span></a>
        </div>
      </div>
    </section>

    ${taglineHTML(["Choose", "your", "test", "online.", "Walk", "in", "at", "your", "time.", "Your", "report", "reaches", "your", "phone", "*within", "*two", "*hours."])}

    <section class="section" style="padding-top:24px">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">Popular tests</span><h2>Most booked in <em>${esc(C.city)}</em></h2></div><a class="btn btn-ghost" href="#tests">All ${TESTS.length} tests ${icon("arrow")}</a></div>
        <div class="tests">${pop.map(testCard).join("")}</div>
      </div>
    </section>

    <section class="section" style="padding-top:24px">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">Health packages</span><h2>More tests, <em>lower price</em></h2></div><p>Bundled checkups priced below the sum of the individual tests.</p></div>
        <div class="tests">${pkgs.map(testCard).join("")}</div>
      </div>
    </section>

    <section class="section" style="padding-top:24px">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">Pay now or later</span><h2>Your choice. <em>Your time.</em></h2></div><p>Paying online lets the lab prepare sooner, so you can visit earlier.</p></div>
        <div class="compare">
          <div class="cmp paid reveal"><span class="tag">Continue with payment</span><div class="big">${C.paidLeadHours}<small>hours</small></div><p>Pay online and visit the lab from ${C.paidLeadHours} hours after booking.</p><div class="clock-art"></div></div>
          <div class="cmp unpaid reveal" style="--i:1"><span class="tag">Continue without payment</span><div class="big">${C.unpaidLeadHours}<small>hours</small></div><p>Pay at the lab counter and visit from ${C.unpaidLeadHours} hours after booking.</p><div class="clock-art"></div></div>
        </div>
      </div>
    </section>

    ${aboutHTML()}
    ${galleryHTML()}
    ${contactHTML()}
    ${finalCtaHTML()}`;
  }

  function aboutHTML() {
    const a = C.about;
    if (!a || !a.photo) return "";
    const who = a.name ? `${a.name}, ${a.role}` : a.role;
    return `<section class="section" id="about-teaser" style="padding-top:24px">
      <div class="wrap">
        <div class="about-hero reveal">
          <img class="about-bg" src="${esc(a.photo)}" alt="${esc(who)}" width="${+a.width || 1264}" height="${+a.height || 848}" loading="lazy" data-parallax="0.18" data-parallax-max="60" data-parallax-desktop onerror="this.closest('#about-teaser').remove()">
          <span class="about-chip">${a.name ? `<b>${esc(a.name)}</b>` : ""}<span>${esc(a.role)}</span></span>
          <div class="about-copy">
            <span class="eyebrow">About us</span>
            <h2 class="serif">A local team, <em>right here in ${esc(C.city)}</em></h2>
            <p>${esc(C.brand)} is run from ${esc(C.city)} for the people of ${esc(C.city)} and nearby villages. We book your tests with our partner lab, tell the lab you're coming, and send your report to your phone, so you spend less time waiting and more time getting on with your day.</p>
            <ul class="about-points">
              <li>${icon("phone")}<span><b>Talk to a real person</b>Call or WhatsApp us at ${esc(C.phone)} for help with booking or reports.</span></li>
              <li>${icon("shield")}<span><b>Trusted partner lab</b>Samples are collected and tested by ${esc(C.partnerLab)}.</span></li>
              <li>${icon("clock")}<span><b>Open every day</b>${hourLabel(C.hours.open)} to ${hourLabel(C.hours.close)}, with reports within ${C.reportHours} hours of your sample.</span></li>
            </ul>
            <div class="hero-cta" style="margin-top:4px"><a class="btn btn-primary" href="#tests">Book a test ${icon("arrow")}</a><a class="btn btn-ghost" href="#about">More about us ${icon("arrow")}</a></div>
          </div>
        </div>
      </div>
    </section>`;
  }

  /* About page: the founder picture as a full-width hero, like the home page */
  function pageAbout() {
    const a = C.about || {};
    const who = a.name ? `${a.name}, ${a.role}` : (a.role || "");
    const nTests = TESTS.filter((t) => t.cat !== "packages").length, nPk = TESTS.length - nTests;
    return `
    ${a.photo ? `<section class="about-page-hero">
      <img class="about-bg" src="${esc(a.photo)}" alt="${esc(who)}" width="${+a.width || 1264}" height="${+a.height || 848}" fetchpriority="high" data-parallax="0.22" data-parallax-max="80" data-parallax-desktop>
      <div class="wrap about-page-copy">
        <div class="hello">${icon("pin")} ${esc(C.city)}, ${esc(C.district)}</div>
        <h1 class="serif"><span class="line"><span>Your bridge</span></span><span class="line"><span><em>to better health</em></span></span><span class="line"><span>in ${esc(C.city)}.</span></span></h1>
        <p class="hero-lead">“Setu” means bridge. ${esc(C.brand)} connects you to a trusted lab: you choose your tests online, we make sure the lab is ready for you, and your report comes to your phone.</p>
        <div class="hero-cta"><a class="btn btn-primary" href="#tests">Book a test ${icon("arrow")}</a></div>
      </div>
      ${who ? `<span class="about-chip">${a.name ? `<b>${esc(a.name)}</b>` : ""}<span>${esc(a.role)}</span></span>` : ""}
    </section>` : ""}

    <section class="section">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">What we do</span><h2>Lab tests without <em>the hassle</em></h2></div><p>We handle the booking and the waiting. You just come in at your time.</p></div>
        <div class="services">
          <div class="svc reveal" style="--i:0"><div class="svc-ic tone-coral">${icon("drop")}</div><h3>Book any test</h3><p>${nTests} tests and ${nPk} health packages: sugar, blood, thyroid, cholesterol, vitamins, fever panels and more, with prices shown upfront.</p></div>
          <div class="svc reveal" style="--i:1"><div class="svc-ic tone-amber">${icon("calendar")}</div><h3>The lab knows you're coming</h3><p>Pick a time. Your booking reaches the lab instantly, and you get a visit code by SMS.</p></div>
          <div class="svc reveal" style="--i:2"><div class="svc-ic tone-mint">${icon("file")}</div><h3>Reports on your phone</h3><p>Your report is ready within ${C.reportHours} hours of giving your sample. We text you when it's ready.</p></div>
        </div>
      </div>
    </section>

    ${taglineHTML(["You", "choose", "the", "test.", "The", "lab", "gets", "ready", "for", "you.", "Your", "report", "comes", "to", "*your", "*phone."])}

    <section class="section" style="padding-top:8px">
      <div class="wrap">
        <div class="about-stats reveal">
          <div><b>${TESTS.length}</b><span>tests & packages</span></div>
          <div><b>${C.reportHours} h</b><span>to your report</span></div>
          <div><b>${hourLabel(C.hours.open).replace(" ", "")} to ${hourLabel(C.hours.close).replace(" ", "")}</b><span>open every day</span></div>
          <div><b>SMS</b><span>updates at every step</span></div>
        </div>
      </div>
    </section>

    <section class="section" style="padding-top:8px">
      <div class="wrap">
        <div class="about-cta reveal">
          <div><span class="eyebrow">Ready when you are</span><h2 class="serif">Book your test in <em>under a minute</em></h2><p class="muted">Questions first? Call or WhatsApp us at ${esc(C.phone)}.</p></div>
          <div class="hero-cta" style="margin:0"><a class="btn btn-primary" href="#tests">Book a test ${icon("arrow")}</a><a class="btn btn-ghost" href="#contact">Contact us</a></div>
        </div>
      </div>
    </section>`;
  }

  /* B11 tagline: words start muted and light up one at a time as the section scrolls into view.
     Words starting with * are shown in gold once lit. */
  function taglineHTML(words) {
    return `<section class="tagline" aria-label="${esc(words.map((w) => w.replace(/^\*/, "")).join(" "))}">
      <div class="wrap"><p aria-hidden="true">${words.map((w) => `<span class="w${w.startsWith("*") ? " gold" : ""}">${esc(w.replace(/^\*/, ""))}</span>`).join(" ")}</p></div>
    </section>`;
  }
  function finalCtaHTML() {
    return `<section class="section" style="padding-top:0">
      <div class="wrap">
        <div class="final-cta reveal">
          <div><span class="eyebrow">Ready when you are</span><h2>Book your lab test <em>in under a minute</em></h2><p class="muted">Pay online to visit from ${C.paidLeadHours} hours, or pay at the lab and visit from ${C.unpaidLeadHours} hours.</p></div>
          <a class="btn btn-primary" href="#tests">Book a test ${icon("arrow")}</a>
        </div>
      </div>
    </section>`;
  }

  function galleryHTML() {
    return `<section class="section" id="gallery">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">Inside the lab</span><h2>See where your <em>sample goes</em></h2></div><p>Photos of the partner lab, collection room and equipment.</p></div>
        <div class="gallery">${window.LAB_GALLERY.map((g, i) => `
          <figure class="reveal" style="--i:${i}" data-full="${esc(g.src)}">
            <img src="${esc(g.src)}" alt="${esc(g.caption)}" loading="lazy" onerror="this.parentNode.classList.add('empty')">
            <div class="ph-inner">${icon("image")}Photo space · ${esc(g.caption)}<br><code>${esc(g.src)}</code></div>
            <figcaption>${esc(g.caption)}</figcaption>
          </figure>`).join("")}</div>
      </div>
    </section>`;
  }

  function contactHTML() {
    const q = encodeURIComponent(isPh(C.address) ? `${C.city}, ${C.district}` : C.address);
    return `<section class="section" id="contact" style="padding-top:24px">
      <div class="wrap">
        <div class="sec-head reveal"><div><span class="eyebrow">Visit & contact</span><h2>Find us in <em>${esc(C.city)}</em></h2></div></div>
        <div class="contact">
          <div class="contact-card reveal">
            <h3>${esc(C.partnerLab)}</h3>
            <div class="c-row">${icon("pin")}<div><b>Address</b><span>${esc(C.address)}</span></div></div>
            <div class="c-row">${icon("clock")}<div><b>Lab hours</b><span>Every day, ${hourLabel(C.hours.open)} to ${hourLabel(C.hours.close)}</span></div></div>
            <div class="c-row">${icon("phone")}<div><b>Call us</b><span>${isPh(C.phone) ? esc(C.phone) : `<a href="tel:${C.phone.replace(/\s/g, "")}">${esc(C.phone)}</a>`}</span></div></div>
            ${C.whatsapp ? `<div class="c-row">${icon("whatsapp")}<div><b>WhatsApp</b><span><a href="https://wa.me/${esc(C.whatsapp)}" target="_blank" rel="noopener">Message us</a></span></div></div>` : ""}
            <a class="btn btn-light" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">${icon("pin")} Get directions</a>
          </div>
          <div class="map reveal" style="--i:1">${C.embedMap === false ? `<a class="map-link" href="https://www.google.com/maps/search/?api=1&query=${q}" target="_blank" rel="noopener">${icon("pin")}<b>${esc(C.city)}</b><span>${esc(C.district)}</span><span class="btn btn-dark btn-sm">Open in Google Maps ${icon("arrow")}</span></a>` : `<iframe title="Map of ${esc(C.city)}" loading="lazy" referrerpolicy="no-referrer-when-downgrade" src="https://maps.google.com/maps?q=${encodeURIComponent(C.city + ", Andhra Pradesh")}&z=14&output=embed"></iframe>`}</div>
        </div>
        <div style="margin-top:64px">
          <div class="sec-head reveal" style="margin-bottom:24px"><div><span class="eyebrow">FAQ</span><h2>Good to <em>know</em></h2></div></div>
          <div class="faq reveal">
            <details><summary>Do I need to fast before a sugar test?</summary><p>For Fasting Blood Sugar (FBS), lipid profile and most packages, don’t eat for 10 to 12 hours (water is fine). For Post Lunch sugar (PPBS), come exactly 2 hours after your meal. HbA1c and Random sugar need no fasting.</p></details>
            <details><summary>Why can I visit sooner if I pay online?</summary><p>Paid bookings are confirmed to the lab right away so it can prepare, and you can visit from ${C.paidLeadHours} hours after booking. If you pay at the lab, you can visit from ${C.unpaidLeadHours} hours after booking.</p></details>
            <details><summary>When will I get my report?</summary><p>Most reports are ready within ${C.reportHours} hours of giving your sample. Some special tests (like Vitamin D and B12) can take up to 6 hours. We send an SMS when it’s ready.</p></details>
            <details><summary>What should I bring?</summary><p>Your phone (for your visit code), any doctor’s prescription, and a photo ID. If you chose to pay at the lab, bring the amount shown in your booking.</p></details>
            <details><summary>Can I cancel a booking?</summary><p>Yes. Open “My bookings” and cancel any visit that hasn’t happened yet.</p></details>
            <details><summary>Do I need a doctor’s prescription?</summary><p>No. You can book any test yourself. If your doctor gave you a prescription, bring it to the lab.</p></details>
            <details><summary>Can I book a test for a family member?</summary><p>Each booking is made in the name of the account that is logged in. To book for someone else, log in with their mobile number.</p></details>
          </div>
        </div>
      </div>
    </section>`;
  }

  function pageTests() {
    const counts = Object.fromEntries(CATS.map((c) => [c.id, c.id === "all" ? TESTS.length : TESTS.filter((t) => t.cat === c.id).length]));
    return `<section class="wrap page-head">
      <span class="eyebrow">Tests & prices</span>
      <h1>Pick your tests. <em>See the price.</em></h1>
      <p>Tap <b>Add</b> on the tests you need, then open the cart to book a lab visit. Prices include sample collection.</p>
    </section>
    <section class="wrap">
      <div class="toolbar">
        <label class="search">${icon("search")}<input id="test-q" placeholder="Search: sugar, thyroid, CBP, vitamin…" value="${esc(state.q)}" aria-label="Search tests"></label>
        <button class="btn btn-dark" data-action="open-cart">${icon("cart")} View cart</button>
      </div>
      <div class="chips">${CATS.map((c) => `<button class="chip ${state.filter === c.id ? "on" : ""}" data-cat="${c.id}">${esc(c.name)}<span class="n">${counts[c.id]}</span></button>`).join("")}</div>
      <div class="tests" id="test-grid"></div>
    </section>`;
  }
  function renderTestGrid() {
    const q = state.q.trim().toLowerCase();
    const list = TESTS.filter((t) => (state.filter === "all" || t.cat === state.filter) && (!q || (t.name + " " + t.keys + " " + t.desc).toLowerCase().includes(q)));
    $("#test-grid").innerHTML = list.length ? list.map(testCard).join("") : `<div class="empty" style="grid-column:1/-1"><div class="e-ic">${icon("search")}</div><h3>No tests found</h3><p>Try another word, or ask our chat assistant.</p></div>`;
    syncAddButtons(); reveal();
  }

  function pageBookings() {
    const all = DB.bookingsFor(state.user.phone);
    const up = all.filter((b) => b.status === "scheduled" || b.status === "collected");
    const past = all.filter((b) => b.status === "ready" || b.status === "cancelled");
    const list = state.bookTab === "upcoming" ? up : past;
    return `<section class="wrap page-head"><span class="eyebrow">My bookings</span><h1>Your lab <em>visits</em></h1><p>Show your visit code at the lab counter. We’ll send you an SMS when your report is ready.</p></section>
    <section class="wrap">
      <div class="tabs"><button class="${state.bookTab === "upcoming" ? "on" : ""}" data-btab="upcoming">Upcoming (${up.length})</button><button class="${state.bookTab === "past" ? "on" : ""}" data-btab="past">Completed (${past.length})</button></div>
      <div class="bk-list">${list.length ? list.map(bookingCard).join("") : `<div class="empty"><div class="e-ic">${icon("calendar")}</div><h3>${state.bookTab === "upcoming" ? "No upcoming visits" : "Nothing here yet"}</h3><p>Book a test and it will show up here.</p><br><a class="btn btn-primary" href="#tests">Book a test</a></div>`}</div>
    </section>`;
  }
  function bookingCard(b, i) {
    const stepIdx = { scheduled: 0, collected: 1, ready: 2, cancelled: -1 }[b.status];
    const eta = b.status === "collected" ? b.reportEta : b.slot + b.reportHours * 3600e3;
    const statusLabel = { scheduled: "Booked", collected: "Sample collected", ready: "Report ready", cancelled: "Cancelled" }[b.status];
    let cd = "";
    if (b.status === "scheduled") cd = `<span class="countdown" data-until="${b.slot}" data-label="Visit in">${icon("clock")} <span></span></span>`;
    if (b.status === "collected") cd = `<span class="countdown" data-until="${b.reportEta}" data-label="Report in">${icon("clock")} <span></span></span>`;
    return `<article class="bk reveal" style="--i:${i}">
      <div class="bk-top">
        <div><div class="bk-id">${b.id} · booked ${ago(b.createdAt)}</div><h3>${b.tests.map((id) => esc(testById(id)?.name || id)).join(", ")}</h3></div>
        <span class="status ${b.status}">${statusLabel}</span>
      </div>
      <div class="bk-grid">
        <div class="kv"><small>Visit time</small><b>${fmtWhen(b.slot)}</b></div>
        <div class="kv"><small>Payment</small><b>${b.paid ? `<span style="color:var(--ok)">Paid</span> ${inr(b.total)}` : `Pay ${inr(b.total)} at lab`}</b></div>
        <div class="kv"><small>${b.status === "ready" ? "Report ready" : "Report expected"}</small><b>${b.status === "ready" ? fmtWhen(b.readyAt) : b.status === "cancelled" ? "Not needed" : "by " + fmtWhen(eta)}</b></div>
        <div class="kv code"><small>Visit code</small><b>${b.status === "cancelled" ? "None" : b.visitCode}</b></div>
      </div>
      ${b.status !== "cancelled" ? `<div class="timeline"><span class="fill" style="width:${stepIdx * 33.3}%"></span>
        <div class="tl done"><span class="dot">${icon("check")}</span>Booked<small>${fmtWhen(b.createdAt)}</small></div>
        <div class="tl ${stepIdx >= 1 ? "done" : "now"}"><span class="dot">${stepIdx >= 1 ? icon("check") : icon("drop")}</span>Sample given<small>${b.collectedAt ? fmtWhen(b.collectedAt) : "at " + fmtTime(b.slot)}</small></div>
        <div class="tl ${stepIdx >= 2 ? "done" : stepIdx === 1 ? "now" : ""}"><span class="dot">${stepIdx >= 2 ? icon("check") : icon("file")}</span>Report ready<small>${b.readyAt ? fmtWhen(b.readyAt) : "within " + b.reportHours + "h"}</small></div>
      </div>` : ""}
      <div class="bk-actions">
        ${cd}
        ${b.status === "scheduled" ? `<button class="btn btn-ghost btn-sm" data-ics="${b.id}">${icon("calendar")} Add to calendar</button><button class="btn btn-ghost btn-sm" data-cancel="${b.id}">${icon("x")} Cancel</button>` : ""}
        ${b.status === "ready" ? `<a class="btn btn-dark btn-sm" href="#reports">${icon("file")} View report</a>` : ""}
      </div>
    </article>`;
  }
  function tickCountdowns() {
    $$(".countdown[data-until]").forEach((el) => {
      const ms = +el.dataset.until - Date.now();
      el.lastElementChild.textContent = ms > 0 ? `${el.dataset.label} ${dur(ms)}` : el.dataset.label === "Visit in" ? "Your slot is now. Please head to the lab." : "Report due any moment";
    });
  }

  function pageReports() {
    const u = state.user;
    const ready = DB.bookingsFor(u.phone).filter((b) => b.status === "ready");
    const pending = DB.bookingsFor(u.phone).filter((b) => b.status === "collected" || b.status === "scheduled");
    const docs = DB.docs(u.phone);
    return `<section class="wrap page-head"><span class="eyebrow">Lab reports</span><h1>Your <em>reports</em>, all in one place</h1><p>Reports from your lab visits appear here automatically. You can also keep old reports and prescriptions in your personal locker.</p></section>
    <section class="wrap">
      ${pending.length ? `<div class="note" style="margin-bottom:16px">${icon("clock")}<span>${pending.length} report${pending.length > 1 ? "s are" : " is"} on the way. <a class="link-btn" href="#bookings">Track in My bookings</a></span></div>` : ""}
      <div class="rp-grid">${ready.length ? ready.map((b, i) => `
        <article class="rp reveal" style="--i:${i}">
          <div class="rp-ic">${icon("file")}</div>
          <div><div class="bk-id">${b.id}</div><h3 class="title-2" style="margin-top:4px">${b.tests.map((id) => esc(testById(id)?.name || id)).join(", ")}</h3></div>
          <div class="meta" style="display:flex;gap:8px;flex-wrap:wrap"><span class="pill ok">${icon("check")} Ready ${fmtWhen(b.readyAt)}</span><span class="pill">${icon("drop")} Sample ${fmtWhen(b.collectedAt)}</span></div>
          ${b.report?.note ? `<p class="small muted">Lab note: ${esc(b.report.note)}</p>` : ""}
          <div class="bk-actions">${b.report?.dataUrl ? `<a class="btn btn-dark btn-sm" href="${b.report.dataUrl}" download="${esc(b.report.fileName || b.id + "-report")}">${icon("download")} Download</a><button class="btn btn-ghost btn-sm" data-view-report="${b.id}">View</button>` : `<span class="small muted">The lab marked this ready. Collect the printed copy at the counter, or ask the lab to upload the PDF.</span>`}</div>
        </article>`).join("") : `<div class="empty" style="grid-column:1/-1"><div class="e-ic">${icon("file")}</div><h3>No lab reports yet</h3><p>After your sample is collected, the report shows up here within ${C.reportHours} hours.</p></div>`}</div>

      <div class="sec-head" style="margin:64px 0 24px"><div><span class="eyebrow">Personal locker</span><h2 style="font-size:2.4rem">Old reports & <em>prescriptions</em></h2></div></div>
      <label class="upload-zone" id="upload-zone">
        ${icon("upload")}<b>Upload a report or prescription</b><span class="small muted">PDF or photo, up to 1.5 MB · stored privately on this device</span>
        <input type="file" id="doc-file" accept="application/pdf,image/*" hidden>
      </label>
      <div class="rp-grid" style="margin-top:16px">${docs.map((d) => `
        <article class="rp"><div class="rp-ic" style="background:var(--coral-soft);color:var(--coral)">${icon(d.type?.startsWith("image") ? "image" : "file")}</div>
          <div><b>${esc(d.name)}</b><div class="small muted">Added ${ago(d.at)} · ${(d.size / 1024).toFixed(0)} KB</div></div>
          <div class="bk-actions"><a class="btn btn-dark btn-sm" href="${d.dataUrl}" download="${esc(d.name)}">${icon("download")} Download</a><button class="btn btn-ghost btn-sm" data-del-doc="${d.id}">${icon("trash")} Delete</button></div>
        </article>`).join("")}</div>
    </section>`;
  }
  function handleDocFile(file) {
    if (!file) return;
    if (file.size > 1.5 * 1024 * 1024) return toast("This file is over 1.5 MB. Choose a smaller file.", "info");
    const r = new FileReader();
    r.onload = () => {
      const ok = DB.addDoc(state.user.phone, { name: file.name, type: file.type, size: file.size, dataUrl: r.result });
      if (!ok) return toast("Storage is full. Delete an old file first.", "info");
      toast("Saved to your locker", "upload"); route();
    };
    r.readAsDataURL(file);
  }

  function pageNotFound() {
    return `<section class="wrap page-head"><span class="eyebrow">Error 404</span><h1>We couldn’t find <em>that page</em></h1><p>The link may be old or mistyped. Go back to the start or book a test.</p>
      <div class="hero-cta" style="margin-top:12px"><a class="btn btn-primary" href="#tests">Book a test ${icon("arrow")}</a><a class="btn btn-ghost" href="#${esc(C.startPage || "home")}">Back to the start</a></div></section>`;
  }
  const ph = (t) => `<span class="ph">${esc(t)}</span>`;
  function pagePrivacy() {
    return `<section class="wrap page-head"><span class="eyebrow">Privacy policy</span><h1>How we handle <em>your data</em></h1><p>Last updated ${ph("{{effective date}}")}. This policy is provided by ${ph("{{legal business name}}")}, the operator of ${esc(C.brand)}.</p></section>
    <section class="wrap legal">
      <h2>What we collect</h2>
      <ul><li>Your mobile number and name, to log you in and to name your bookings.</li><li>Profile details you choose to add: email, gender, date of birth, blood group, height, weight, address, emergency contact, health conditions, allergies and medicines.</li><li>Your bookings, visit codes and reports, and any files you upload to your locker.</li></ul>
      <h2>Where it is kept</h2>
      <p>In this version of the website, your profile, bookings and uploaded files are saved in your browser on this device. To send OTPs and SMS updates, your mobile number and the message are sent to our server and our SMS gateway. The server keeps only a coded (hashed) form of your number to limit how many messages can be sent.</p>
      <h2>Who we share it with</h2>
      <p>When you book, your name, mobile number, tests and the health details shown to the lab (age, gender, blood group and conditions) are shared with our partner lab, ${isPh(C.partnerLab) ? ph(C.partnerLab) : esc(C.partnerLab)}, so it can prepare for your visit. We do not sell your data.</p>
      <h2>Your choices</h2>
      <p>You can edit your profile, delete files from your locker and log out at any time. To ask for a copy of your data or to have it deleted, contact us at ${isPh(C.email) ? ph(C.email) : esc(C.email)}.</p>
    </section>`;
  }
  function pageTerms() {
    return `<section class="wrap page-head"><span class="eyebrow">Terms of use</span><h1>Terms for using <em>${esc(C.brand)}</em></h1><p>Last updated ${ph("{{effective date}}")}. ${esc(C.brand)} is operated by ${ph("{{legal business name}}")}.</p></section>
    <section class="wrap legal">
      <h2>The service</h2>
      <p>${esc(C.brand)} lets you book lab tests at our partner lab in ${esc(C.city)}, choose a visit time and receive your reports. Samples are collected and tested by the partner lab.</p>
      <h2>Bookings and payments</h2>
      <p>If you pay online, you can visit from ${C.paidLeadHours} hours after booking. If you pay at the lab, you can visit from ${C.unpaidLeadHours} hours after booking. You can cancel any visit that hasn’t happened yet from “My bookings”. Prices are shown before you book.</p>
      <h2>Reports and medical advice</h2>
      <p>Reports are prepared by the partner lab. ${esc(C.brand)} does not give medical advice. Please discuss your results with your doctor.</p>
      <h2>Contact</h2>
      <p>Questions about these terms: ${isPh(C.email) ? ph(C.email) : esc(C.email)}.</p>
    </section>`;
  }

  function pageNotifications() {
    const list = DB.notes(state.user.phone);
    const html = `<section class="wrap page-head"><span class="eyebrow">Notifications</span><h1>Messages & <em>alerts</em></h1><p>Copies of the SMS updates we send you.</p></section>
    <section class="wrap"><div class="notes">${list.length ? list.map((n, i) => {
      const ic = { booking: ["calendar", "tone-mint"], ready: ["file", "tone-coral"], collected: ["drop", "tone-amber"], welcome: ["spark", "tone-violet"], cancel: ["x", "tone-deep"], paid: ["wallet", "tone-mint"] }[n.kind] || ["bell", "tone-deep"];
      return `<div class="n-item ${n.read ? "" : "unread"}" style="animation-delay:${i * 40}ms"><span class="n-ic ${ic[1]}">${icon(ic[0])}</span><div><b>${esc(n.title)}</b><p>${esc(n.body)}</p><time>${ago(n.at)}</time></div></div>`;
    }).join("") : `<div class="empty"><div class="e-ic">${icon("bell")}</div><h3>All quiet</h3><p>Booking and report alerts will appear here.</p></div>`}</div></section>`;
    setTimeout(() => { DB.markNotesRead(state.user.phone); refreshChrome(); }, 1200);
    return html;
  }

  /* ---------- profile ---------- */
  const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-", "?"];
  const CONDITIONS = ["Diabetes", "High BP", "Thyroid", "Heart disease", "Asthma", "Kidney disease", "Pregnant", "None"];
  const PROFILE_KEYS = ["name", "username", "email", "gender", "dob", "bloodGroup", "height", "weight", "address", "emergencyName", "emergencyPhone"];
  function completeness(u) { return Math.round((PROFILE_KEYS.filter((k) => u[k]).length / PROFILE_KEYS.length) * 100); }
  function bmiInfo(h, w) {
    h = +h; w = +w; if (!h || !w) return null;
    const v = w / Math.pow(h / 100, 2);
    const cat = v < 18.5 ? ["Underweight", "#2f8fd1"] : v < 25 ? ["Healthy", "#1a9c6b"] : v < 30 ? ["Overweight", "#c98400"] : ["Obese", "#e2553f"];
    return { v: v.toFixed(1), cat: cat[0], color: cat[1], pos: Math.min(100, Math.max(0, ((v - 10) / 30) * 100)) };
  }
  const ageOf = (dob) => { if (!dob) return ""; const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a >= 0 && a < 130 ? a : ""; };

  function pageProfile() {
    const u = state.user, pct = completeness(u), bmi = bmiInfo(u.height, u.weight);
    const bks = DB.bookingsFor(u.phone);
    const conds = u.conditions || [];
    const C2 = 2 * Math.PI * 46;
    return `<section class="wrap" style="padding-top:32px">
      <div class="profile-hero reveal">
        <span class="avatar xl">${esc(initials(u.name))}</span>
        <div>
          <h1>${esc(u.name)}</h1>
          <div class="handle">@${esc(u.username || "")}</div>
          <div class="ph-badges"><span>${icon("shield")} ${fmtPhone(u.phone)} verified</span>${u.bloodGroup ? `<span>${icon("drop")} ${esc(u.bloodGroup)}</span>` : ""}<span>${icon("calendar")} Member since ${new Date(u.createdAt || Date.now()).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span></div>
        </div>
        <div class="ring"><svg width="110" height="110"><circle class="bgc" cx="55" cy="55" r="46"/><circle class="fgc" cx="55" cy="55" r="46" stroke-dasharray="${C2}" stroke-dashoffset="${C2}" data-ring="${C2 * (1 - pct / 100)}"/></svg><div><span><b>${pct}%</b>profile<br>complete</span></div></div>
      </div>

      <div class="vitals">
        <div class="vital reveal" style="--i:0"><div class="v-ic tone-coral">${icon("drop")}</div><small>Blood group</small><b>${esc(u.bloodGroup || "Not set")}</b></div>
        <div class="vital reveal" style="--i:1"><div class="v-ic tone-mint">${icon("ruler")}</div><small>Height</small><b>${u.height ? esc(u.height) + " <span>cm</span>" : "Not set"}</b></div>
        <div class="vital reveal" style="--i:2"><div class="v-ic tone-amber">${icon("scale")}</div><small>Weight</small><b>${u.weight ? esc(u.weight) + " <span>kg</span>" : "Not set"}</b></div>
        <div class="vital reveal" style="--i:3"><div class="v-ic tone-violet">${icon("pulse")}</div><small>BMI</small><b id="bmi-v">${bmi ? `${bmi.v} <span style="color:${bmi.color}">${bmi.cat}</span>` : "Not set"}</b><div class="bmi-bar"><span class="seg" style="width:18.5%;background:#7CC4F2"></span><span class="seg" style="width:31.5%;background:#3FBF8F"></span><span class="seg" style="width:16%;background:#F3A93A"></span><span class="seg" style="width:34%;background:#E2553F"></span><i id="bmi-i" style="left:${bmi ? bmi.pos : 0}%;${bmi ? "" : "display:none"}"></i></div></div>
      </div>

      <form id="profile-form" novalidate>
        <div class="form-card reveal">
          <h3>${icon("user")} Personal details</h3>
          <div class="form-grid">
            <label class="field"><span>Full name *</span><input name="name" value="${esc(u.name)}" required></label>
            <label class="field"><span>Username</span><input name="username" value="${esc(u.username || "")}" placeholder="e.g. ravi_k"><small class="err" data-err="username"></small></label>
            <label class="field"><span>Email address</span><input name="email" type="email" value="${esc(u.email || "")}" placeholder="you@example.com"><small class="err" data-err="pemail"></small></label>
            <label class="field"><span>Phone number</span><input value="${fmtPhone(u.phone)}" readonly></label>
            <label class="field"><span>Gender</span><select name="gender"><option value="">Select</option>${["Male", "Female", "Other"].map((g) => `<option ${u.gender === g ? "selected" : ""}>${g}</option>`).join("")}</select></label>
            <label class="field"><span>Date of birth ${u.dob ? `· <b id="age">${ageOf(u.dob)} yrs</b>` : `<b id="age"></b>`}</span><input name="dob" type="date" value="${esc(u.dob || "")}" max="${new Date().toISOString().slice(0, 10)}"></label>
          </div>
        </div>

        <div class="form-card reveal">
          <h3>${icon("pulse")} Health details</h3>
          <div class="form-grid">
            <div class="field span-3"><span>Blood group</span><div class="bg-pick">${BLOOD.map((g) => `<button type="button" data-bg="${g}" class="${(u.bloodGroup || "") === (g === "?" ? "Don’t know" : g) ? "on" : ""}">${g === "?" ? "?" : g}</button>`).join("")}</div><input type="hidden" name="bloodGroup" value="${esc(u.bloodGroup || "")}"></div>
            <label class="field"><span>Height (cm)</span><input name="height" type="number" min="40" max="250" inputmode="decimal" value="${esc(u.height || "")}" placeholder="170"></label>
            <label class="field"><span>Weight (kg)</span><input name="weight" type="number" min="2" max="300" inputmode="decimal" value="${esc(u.weight || "")}" placeholder="65"></label>
            <label class="field"><span>Doctor’s name (optional)</span><input name="doctor" value="${esc(u.doctor || "")}" placeholder="Dr. …"></label>
            <div class="field span-3"><span>Known conditions</span><div class="toggle-chips">${CONDITIONS.map((c) => `<button type="button" data-cond="${c}" class="${conds.includes(c) ? "on" : ""}">${c}</button>`).join("")}</div></div>
            <label class="field"><span>Allergies</span><input name="allergies" value="${esc(u.allergies || "")}" placeholder="e.g. Penicillin"></label>
            <label class="field span-2"><span>Current medicines</span><input name="medicines" value="${esc(u.medicines || "")}" placeholder="e.g. Metformin 500 mg"></label>
          </div>
        </div>

        <div class="form-card reveal">
          <h3>${icon("pin")} Address & emergency contact</h3>
          <div class="form-grid">
            <label class="field span-3"><span>Address</span><textarea name="address" placeholder="House no, street, area, ${esc(C.city)}">${esc(u.address || "")}</textarea></label>
            <label class="field"><span>Emergency contact name</span><input name="emergencyName" value="${esc(u.emergencyName || "")}"></label>
            <label class="field"><span>Emergency contact phone</span><input name="emergencyPhone" type="tel" inputmode="numeric" maxlength="10" value="${esc(u.emergencyPhone || "")}"><small class="err" data-err="ephone"></small></label>
            <label class="field"><span>Relation</span><input name="emergencyRelation" value="${esc(u.emergencyRelation || "")}" placeholder="e.g. Father"></label>
          </div>
        </div>

        <div class="form-card reveal">
          <h3>${icon("calendar")} Activity</h3>
          <div class="bk-grid">
            <div class="kv"><small>Total bookings</small><b>${bks.length}</b></div>
            <div class="kv"><small>Reports ready</small><b>${bks.filter((b) => b.status === "ready").length}</b></div>
            <div class="kv"><small>Amount paid online</small><b>${inr(bks.filter((b) => b.paid && b.status !== "cancelled").reduce((s, b) => s + b.total, 0))}</b></div>
            <div class="kv"><small>Files in locker</small><b>${DB.docs(u.phone).length}</b></div>
          </div>
        </div>

        <div class="save-bar"><button type="button" class="btn btn-ghost" data-action="logout">${icon("logout")} Log out</button><button class="btn btn-primary" type="submit">${icon("check")} Save profile</button></div>
      </form>
    </section>`;
  }
  function bindProfile() {
    const f = $("#profile-form"); if (!f) return;
    setTimeout(() => { const r = $("[data-ring]"); if (r) r.style.strokeDashoffset = r.dataset.ring; }, 150);
    f.addEventListener("click", (e) => {
      const bg = e.target.closest("[data-bg]");
      if (bg) { $$("[data-bg]", f).forEach((b) => b.classList.toggle("on", b === bg)); f.bloodGroup.value = bg.dataset.bg === "?" ? "Don’t know" : bg.dataset.bg; }
      const c = e.target.closest("[data-cond]");
      if (c) {
        const isNone = c.dataset.cond === "None";
        if (isNone) $$("[data-cond]", f).forEach((b) => b !== c && b.classList.remove("on"));
        else $("[data-cond='None']", f).classList.remove("on");
        c.classList.toggle("on");
      }
    });
    const upd = () => {
      const b = bmiInfo(f.height.value, f.weight.value);
      $("#bmi-v").innerHTML = b ? `${b.v} <span style="color:${b.color}">${b.cat}</span>` : "Not set";
      const i = $("#bmi-i"); i.style.display = b ? "" : "none"; if (b) i.style.left = b.pos + "%";
      const a = ageOf(f.dob.value); $("#age").textContent = a !== "" ? a + " yrs" : "";
    };
    ["height", "weight", "dob"].forEach((n) => f[n].addEventListener("input", upd));
    f.emergencyPhone.addEventListener("input", (e) => (e.target.value = e.target.value.replace(/\D/g, "").slice(0, 10)));
    f.addEventListener("submit", (e) => {
      e.preventDefault();
      $$(".err", f).forEach((x) => (x.textContent = ""));
      const d = Object.fromEntries(new FormData(f).entries());
      Object.keys(d).forEach((k) => (d[k] = String(d[k]).trim()));
      if (d.name.length < 2) { f.name.focus(); return toast("Please enter your name", "info"); }
      if (d.username && !/^[a-zA-Z0-9_.]{3,20}$/.test(d.username)) return setErr("username", "Use 3 to 20 letters, numbers, _ or .");
      if (d.username && DB.usernameTaken(d.username, state.user.phone)) return setErr("username", "That username is taken.");
      if (d.email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email)) return setErr("pemail", "Enter a valid email.");
      if (d.emergencyPhone && !/^[6-9]\d{9}$/.test(d.emergencyPhone)) return setErr("ephone", "Enter a 10 digit mobile number.");
      d.conditions = $$("[data-cond].on", f).map((b) => b.dataset.cond);
      state.user = DB.saveUser({ ...state.user, ...d });
      refreshChrome(); toast("Profile saved"); route();
    });
  }

  /* ======================================================================
     ROUTER
     ====================================================================== */
  const SECTION_ROUTES = { services: "services", gallery: "gallery", contact: "contact", how: "how", "about-us": "about-teaser" };
  let lastPage = "";
  function route() {
    if (!state.user) return;
    const raw = location.hash.replace(/^#\/?/, "") || C.startPage || "home";
    const name = raw.split("/")[0];
    const page = SECTION_ROUTES[name] ? "home" : name;
    const pages = { home: pageHome, about: pageAbout, tests: pageTests, bookings: pageBookings, reports: pageReports, profile: pageProfile, notifications: pageNotifications, privacy: pagePrivacy, terms: pageTerms };
    const fn = pages[page] || pageNotFound;
    const view = $("#view");
    view.innerHTML = fn();
    if (page !== lastPage) { view.classList.remove("enter"); void view.offsetWidth; view.classList.add("enter"); }
    $$("[data-nav]").forEach((a) => a.classList.toggle("active", a.dataset.nav === (SECTION_ROUTES[name] ? name : page)));
    setNav(false);

    if (page === "tests") {
      renderTestGrid();
      $("#test-q").addEventListener("input", (e) => { state.q = e.target.value; renderTestGrid(); });
    }
    if (page === "profile") bindProfile();
    if (page === "reports") {
      const z = $("#upload-zone"), fi = $("#doc-file");
      fi.addEventListener("change", () => handleDocFile(fi.files[0]));
      ["dragover", "dragenter"].forEach((ev) => z.addEventListener(ev, (e) => { e.preventDefault(); z.classList.add("drag"); }));
      ["dragleave", "drop"].forEach((ev) => z.addEventListener(ev, (e) => { e.preventDefault(); z.classList.remove("drag"); }));
      z.addEventListener("drop", (e) => handleDocFile(e.dataTransfer.files[0]));
    }
    syncAddButtons(); reveal(); counters(); spotlight(); tickCountdowns(); refreshChrome(); scrollFx();

    if (SECTION_ROUTES[name]) {
      const el = document.getElementById(SECTION_ROUTES[name]);
      if (el) setTimeout(() => window.scrollTo({ top: el.getBoundingClientRect().top + scrollY - 70, behavior: page === lastPage ? "smooth" : "auto" }), 40);
    } else if (page !== lastPage) window.scrollTo(0, 0);
    lastPage = page;
  }

  /* ---------- animations ---------- */
  let io;
  function reveal() {
    io = io || new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: "0px 0px -40px 0px" });
    $$(".reveal:not(.in)").forEach((el) => io.observe(el));
  }
  function counters() {
    $$("[data-count]").forEach((el) => {
      const end = +el.dataset.count, t0 = performance.now(), d = 1400;
      const step = (t) => { const p = Math.min(1, (t - t0) / d); el.textContent = Math.round(end * (1 - Math.pow(1 - p, 3))); if (p < 1) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    });
  }
  function spotlight() {
    $$(".svc").forEach((c) => c.addEventListener("pointermove", (e) => {
      const r = c.getBoundingClientRect();
      c.style.setProperty("--mx", e.clientX - r.left + "px"); c.style.setProperty("--my", e.clientY - r.top + "px");
    }));
  }

  /* ======================================================================
     GLOBAL EVENTS
     ====================================================================== */
  function initEvents() {
    document.addEventListener("click", (e) => {
      const t = e.target;
      const add = t.closest("[data-add]"); if (add) { e.preventDefault(); return toggleCart(add.dataset.add, add); }
      const rm = t.closest("[data-remove]"); if (rm) return toggleCart(rm.dataset.remove);
      const cat = t.closest("[data-cat]"); if (cat) { state.filter = cat.dataset.cat; $$("[data-cat]").forEach((c) => c.classList.toggle("on", c === cat)); return renderTestGrid(); }
      const bt = t.closest("[data-btab]"); if (bt) { state.bookTab = bt.dataset.btab; return route(); }
      const ics = t.closest("[data-ics]"); if (ics) return downloadICS(ics.dataset.ics);
      const cx = t.closest("[data-cancel]"); if (cx) return cancelBooking(cx.dataset.cancel);
      const dd = t.closest("[data-del-doc]"); if (dd) return askConfirm("Delete file?", "This removes the file from your locker.", "Delete", () => { DB.removeDoc(state.user.phone, dd.dataset.delDoc); route(); });
      const vr = t.closest("[data-view-report]"); if (vr) return viewReport(vr.dataset.viewReport);
      const fig = t.closest(".gallery figure:not(.empty)"); if (fig) return lightbox(fig.dataset.full);

      // checkout controls
      const pay = t.closest("[data-pay]"); if (pay && co) { co.paid = pay.dataset.pay === "1"; co.slot = null; co.dayIdx = 0; return renderCheckout(); }
      if (t.closest("[data-co-next]") && co) {
        if (co.step === 1 && co.paid !== null) co.step = 2;
        else if (co.step === 2 && co.slot) { if (co.paid) co.step = 3; else return finishBooking(); }
        return renderCheckout();
      }
      if (t.closest("[data-co-back]") && co) { co.step = co.step === 3 ? 2 : 1; return renderCheckout(); }
      const day = t.closest("[data-day]"); if (day && co) { co.dayIdx = +day.dataset.day; co.slot = co.plan.days[co.dayIdx].slots[0]; return renderCheckout(); }
      const sl = t.closest("[data-slot]"); if (sl && co) { co.slot = +sl.dataset.slot; $$("[data-slot]").forEach((s) => s.classList.toggle("on", s === sl)); $("[data-co-next]").disabled = false; return; }
      const pm = t.closest("[data-method]"); if (pm && co) { co.method = pm.dataset.method; $$("[data-method]").forEach((m) => m.classList.toggle("sel", m === pm)); return; }
      if (t.closest("[data-co-pay]") && co) { co.step = "paying"; renderCheckout(); setTimeout(() => co && finishBooking(), 1700); return; }

      const act = t.closest("[data-action]"); if (!act) return;
      const a = act.dataset.action;
      if (a === "open-cart") openCart();
      if (a === "close-cart") closeCart();
      if (a === "checkout") startCheckout();
      if (a === "close-modal") closeModal();
      if (a === "logout") logout();
      if (a === "skip") { e.preventDefault(); $("#view").focus({ preventScroll: true }); window.scrollTo(0, 0); }
    });
    $("#scrim").addEventListener("click", closeCart);
    $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" && co?.step !== "paying") closeModal(); });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") { if (!$("#modal").hidden && co?.step !== "paying") closeModal(); closeCart(); $(".lightbox")?.remove(); } });
    window.addEventListener("hashchange", () => { if (!$("#modal").hidden && co?.step !== "paying") closeModal(); closeCart(); route(); });
    setInterval(tickCountdowns, 30000);

    // live updates from the lab desk (other tab) → show "SMS" + refresh
    window.addEventListener("storage", (e) => {
      if (!e.key || !e.key.startsWith(DB.prefix) || !state.user) return;
      if (e.key === DB.prefix + "session" && !DB.session()) return logout();
      state.user = DB.getUser(state.user.phone) || state.user;
      const fresh = DB.notes(state.user.phone).filter((n) => !state.seenNotes.has(n.id));
      fresh.reverse().forEach((n) => { state.seenNotes.add(n.id); sms(esc(n.body)); });
      refreshChrome();
      const page = (location.hash.replace(/^#\/?/, "") || "home").split("/")[0];
      if (["bookings", "reports", "notifications", "home"].includes(page) && $("#modal").hidden) route();
    });
  }
  function cancelBooking(id) {
    const b = DB.getBooking(id); if (!b || b.status !== "scheduled") return;
    askConfirm("Cancel this visit?", `Booking ${id} on ${fmtWhen(b.slot)} will be cancelled.${b.paid ? " Your online payment will be refunded." : ""}`, "Cancel visit", () => doCancel(b));
  }
  function doCancel(b) {
    const id = b.id;
    DB.updateBooking(id, { status: "cancelled", cancelledAt: Date.now() });
    DB.pushLabFeed({ type: "cancel", bookingId: id });
    DB.notify(b.phone, "Booking cancelled", `Booking ${id} has been cancelled.${b.paid ? " Your online payment of " + inr(b.total) + " will be refunded to the same account." : ""}`, "cancel");
    state.seenNotes = new Set(DB.notes(b.phone).map((n) => n.id));
    toast("Booking cancelled", "x"); route();
    textPatient("cancel", { id, total: b.total, paid: b.paid });
  }
  function viewReport(id) {
    const b = DB.getBooking(id); if (!b?.report?.dataUrl) return;
    const isImg = (b.report.type || "").startsWith("image");
    openModal(`<div class="m-head"><h3>Report ${esc(b.id)}</h3><button class="icon-btn" data-action="close-modal">${icon("x")}</button></div>
      <div class="m-body">${isImg ? `<img src="${b.report.dataUrl}" alt="Lab report" style="border-radius:12px">` : `<iframe src="${b.report.dataUrl}" title="Lab report" style="width:100%;height:60vh;border:0;border-radius:12px;background:#fff"></iframe>`}
      <a class="btn btn-dark" href="${b.report.dataUrl}" download="${esc(b.report.fileName || b.id)}">${icon("download")} Download</a></div>`);
  }
  function lightbox(src) {
    const lb = document.createElement("div"); lb.className = "lightbox";
    lb.innerHTML = `<img src="${esc(src)}" alt="">`; lb.onclick = () => lb.remove();
    document.body.appendChild(lb);
  }

  /* ======================================================================
     BOOT
     ====================================================================== */
  function enterSite() { refreshChrome(); route(); }
  /* ---------- scroll effects: gold progress line, "pour" back-to-top vial, parallax pictures ---------- */
  let scrollFx = () => {};
  function initScrollFx() {
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const bar = document.createElement("div"); bar.className = "scroll-progress"; bar.setAttribute("aria-hidden", "true");
    const btn = document.createElement("button"); btn.className = "scroll-top"; btn.setAttribute("aria-label", "Back to top");
    btn.innerHTML = `<span class="pour" aria-hidden="true"><span class="pour-liquid"><svg class="pour-wave" viewBox="0 0 120 8" preserveAspectRatio="none"><path fill="currentColor" d="M0 4 Q7.5 0 15 4 T30 4 T45 4 T60 4 T75 4 T90 4 T105 4 T120 4 V8 H0z"/></svg></span></span>${icon("up")}`;
    document.body.append(bar, btn);
    const liquid = btn.querySelector(".pour-liquid");
    btn.addEventListener("click", () => window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" }));
    let ticking = false;
    function update() {
      ticking = false;
      const max = document.documentElement.scrollHeight - innerHeight;
      const p = max > 0 ? Math.min(1, Math.max(0, scrollY / max)) : 0;
      bar.style.transform = `scaleX(${p})`;
      liquid.style.transform = `translateY(${((1 - (0.08 + p * 0.92)) * 100).toFixed(1)}%)`;
      btn.classList.toggle("show", scrollY > 450);
      btn.classList.toggle("full", p > .98);
      // B11 tagline: light words one at a time, in reading order, as the section passes a trigger line
      $$(".tagline").forEach((sec) => {
        const words = $$(".w", sec);
        if (reduce) { words.forEach((w) => w.classList.add("lit")); return; }
        const r = sec.getBoundingClientRect();
        const prog = (innerHeight * 0.8 - r.top) / (r.height + innerHeight * 0.3);
        const n = Math.max(+sec.dataset.lit || 0, Math.round(Math.min(1, Math.max(0, prog)) * words.length));
        sec.dataset.lit = n;
        words.forEach((w, i) => w.classList.toggle("lit", i < n));
      });
      const wide = innerWidth >= 860, vc = innerHeight / 2;
      $$("[data-parallax]").forEach((el) => {
        if (reduce || (el.hasAttribute("data-parallax-desktop") && !wide)) { el.style.setProperty("--py", "0px"); return; }
        const r = (el.parentElement || el).getBoundingClientRect();
        if (r.bottom < -200 || r.top > innerHeight + 200) return;
        const lim = +el.dataset.parallaxMax || 60;
        const off = Math.max(-lim, Math.min(lim, (vc - (r.top + r.height / 2)) * +el.dataset.parallax));
        el.style.setProperty("--py", off.toFixed(1) + "px");
      });
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener("scroll", onScroll, { passive: true });
    addEventListener("resize", onScroll);
    scrollFx = () => requestAnimationFrame(update);
  }

  function boot() {
    initChrome(); initGate(); initEvents(); initScrollFx();
    const s = DB.session();
    if (s && DB.getUser(s)?.name) {
      state.user = DB.getUser(s);
      state.seenNotes = new Set(DB.notes(s).map((n) => n.id));
      enterSite();
    } else showGate();
  }

  /* API used by the chatbot */
  window.LabApp = {
    user: () => state.user,
    bookings: () => (state.user ? DB.bookingsFor(state.user.phone) : []),
    cart: getCart,
    toggleCart, openCart, startCheckout, slotPlan, fmtWhen, fmtTime, inr, esc, testById, hourLabel,
    go: (h) => { location.hash = h; },
  };

  boot();
})();
