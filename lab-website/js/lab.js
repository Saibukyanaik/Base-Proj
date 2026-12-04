/* ==========================================================================
   Lab Desk – for the partner lab's reception.
   Shows today's visits live, verifies visit codes, marks sample collected
   (starts the 2-hour report clock) and sends the report to the patient.
   ========================================================================== */
(function () {
  const C = window.LAB_CONFIG, T = window.LAB_TESTS;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const inr = (n) => "₹" + Number(n || 0).toLocaleString("en-IN");
  const tname = (id) => (T.find((t) => t.id === id) || {}).name || id;
  const fmtTime = (d) => new Date(d).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  const fmtDate = (d) => new Date(d).toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
  const age = (dob) => { if (!dob) return ""; const d = new Date(dob), n = new Date(); let a = n.getFullYear() - d.getFullYear(); if (n < new Date(n.getFullYear(), d.getMonth(), d.getDate())) a--; return a; };
  const KEY = "labsetu.desk";
  let range = "today", q = "", sound = true, known = new Set(), unlocked = false;

  $$("[data-brand]").forEach((e) => (e.textContent = C.brand));
  $$("[data-logo]").forEach((e) => (e.innerHTML = LOGO_SVG));
  $$("[data-icon]").forEach((e) => (e.innerHTML = icon(e.dataset.icon)));

  function toast(m) {
    const t = document.createElement("div"); t.className = "toast"; t.innerHTML = icon("bell") + `<span>${esc(m)}</span>`;
    $("#toast-stack").appendChild(t); setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 400); }, 4000);
  }
  function chime() {
    if (!sound) return;
    try {
      const ac = new (window.AudioContext || window.webkitAudioContext)();
      [880, 1320].forEach((f, i) => {
        const o = ac.createOscillator(), g = ac.createGain();
        o.frequency.value = f; o.type = "sine"; o.connect(g); g.connect(ac.destination);
        const t0 = ac.currentTime + i * 0.18;
        g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.25, t0 + 0.02); g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.4);
        o.start(t0); o.stop(t0 + 0.45);
      });
    } catch {}
  }

  /* ---------- PIN ---------- */
  function unlock() { unlocked = true; $("#gate").hidden = true; $("#desk").hidden = false; known = new Set(DB.bookings().map((b) => b.id)); render(); }
  /* With the server running, the PIN is checked by the server (LAB_PIN in server/.env) and the desk
     gets a token that lets it text patients through SMS Gateway for Android. Without it: demo PIN. */
  let server = null;
  const ready = (async () => {
    if (location.protocol === "file:") return;
    try {
      const r = await fetch("api/config", { cache: "no-store", signal: AbortSignal.timeout(4000) });
      const j = r.ok ? await r.json() : {};
      if (j.otp === "sms" || j.otp === "server-demo") server = j;
    } catch {}
    if (server?.labLogin) $(".demo-note").hidden = true;
  })();
  const ss = (k, v) => { try { if (v === undefined) return sessionStorage.getItem(k); if (v === null) sessionStorage.removeItem(k); else sessionStorage.setItem(k, v); } catch { return null; } };
  if (ss(KEY) === "1") unlock();
  $("#pin-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    await ready;
    const pin = $("#pin").value, err = $("#pin-err");
    if (server?.labLogin) {
      let r, j = {};
      try { r = await fetch("api/lab/login", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin }) }); j = await r.json(); }
      catch { err.textContent = "Couldn't reach the server."; return; }
      if (!r.ok) { err.textContent = j.error || "Wrong PIN"; $("#pin").value = ""; return; }
      ss(KEY, "1"); ss(KEY + ".token", j.token); return unlock();
    }
    if (pin === String(C.labDeskPin)) { ss(KEY, "1"); unlock(); if (server) toast("Patient SMS is off: add LAB_PIN to server/.env"); }
    else { err.textContent = "Wrong PIN"; $("#pin").value = ""; }
  });
  $("#lock-btn").addEventListener("click", () => { ss(KEY, null); ss(KEY + ".token", null); location.reload(); });

  async function textPatient(kind, b, facts = {}) {
    await ready;
    if (!server) return;                                   // demo: in-app notification only
    const token = ss(KEY + ".token");
    if (!token) return toast("SMS not sent: lock the desk and log in again with the server PIN");
    try {
      const r = await fetch("api/notify", { method: "POST", headers: { "Content-Type": "application/json", Authorization: "Bearer " + token },
        body: JSON.stringify({ kind, phone: b.phone, booking: { id: b.id, ...facts } }) });
      const j = await r.json().catch(() => ({}));
      if (r.status === 401) { ss(KEY + ".token", null); return toast("Desk login expired: lock and log in again to send SMS"); }
      toast(r.ok ? (j.demoText ? "Test mode SMS: " + j.demoText : `SMS sent to ${b.name}`) : (j.error || "Couldn't send the SMS"));
    } catch { toast("Couldn't send the SMS"); }
  }
  $("#sound-btn").addEventListener("click", (e) => { sound = !sound; e.target.textContent = sound ? "🔔 Sound on" : "🔕 Sound off"; if (sound) chime(); });

  /* ---------- render ---------- */
  function list() {
    const now = Date.now(), all = DB.bookings();
    let l = all.filter((b) => range === "all" || (range === "today" ? sameDay(b.slot, now) : b.slot >= new Date().setHours(0, 0, 0, 0)));
    if (q) { const s = q.toLowerCase(); l = l.filter((b) => (b.name + " " + b.phone + " " + b.id).toLowerCase().includes(s)); }
    return l.sort((a, b) => a.slot - b.slot);
  }
  function render(newIds = []) {
    if (!unlocked) return;
    $("#desk-date").textContent = new Date().toLocaleDateString("en-IN", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const today = DB.bookings().filter((b) => sameDay(b.slot, Date.now()) && b.status !== "cancelled");
    const stat = (l, v) => `<div class="ds"><small>${l}</small><b>${v}</b></div>`;
    $("#stats").innerHTML =
      stat("Visits today", today.length) +
      stat("Paid online", today.filter((b) => b.paid && b.payMethod !== "at-lab-paid").length) +
      stat("Pay at lab", today.filter((b) => !b.paid).length) +
      stat("Samples collected", today.filter((b) => b.status === "collected" || b.status === "ready").length) +
      stat("Reports sent", today.filter((b) => b.status === "ready").length);

    const rows = list();
    $("#empty").hidden = !!rows.length;
    $("#rows").innerHTML = rows.map((b) => {
      const u = DB.getUser(b.phone) || {};
      const late = b.status === "scheduled" && Date.now() > b.slot + 30 * 60000;
      const due = b.status === "collected" && Date.now() > b.reportEta;
      const st = { scheduled: late ? "Not arrived" : "Expected", collected: due ? "Report overdue" : "Sample taken", ready: "Report sent", cancelled: "Cancelled" }[b.status];
      const info = [u.gender, age(u.dob) !== "" ? age(u.dob) + " yrs" : "", u.bloodGroup ? "Blood " + u.bloodGroup : ""].filter(Boolean).join(" · ");
      return `<tr class="${newIds.includes(b.id) ? "new" : ""}">
        <td><div class="time">${fmtTime(b.slot)}</div><small class="muted">${range === "today" ? "" : fmtDate(b.slot)}</small><div class="tiny muted">${esc(b.id)}</div></td>
        <td><b>${esc(b.name)}</b><div class="small muted">+91 ${esc(b.phone)}</div>${info ? `<div class="tiny muted">${esc(info)}</div>` : ""}${(u.conditions || []).filter((c) => c !== "None").length ? `<div class="tiny" style="color:var(--coral)">${esc(u.conditions.filter((c) => c !== "None").join(", "))}</div>` : ""}</td>
        <td>${b.tests.map((id) => `<div class="small">• ${esc(tname(id))}</div>`).join("")}${Math.max(...b.tests.map((id) => (T.find((t) => t.id === id) || {}).fasting || 0)) ? `<span class="pill fast" style="margin-top:4px">Fasting test</span>` : ""}</td>
        <td><b>${inr(b.total)}</b><br>${b.paid ? `<span class="pill ok">Paid ${b.payMethod === "at-lab-paid" ? "at lab" : "online"}</span>` : `<span class="pill warn">Collect at counter</span>`}</td>
        <td><span class="status ${b.status}">${st}</span>${b.status === "collected" ? `<div class="tiny muted" style="margin-top:8px">Report due ${fmtTime(b.reportEta)}</div>` : ""}</td>
        <td><div class="desk-actions">
          ${!b.paid && b.status !== "cancelled" ? `<button class="btn btn-ghost btn-sm" data-paid="${b.id}">Mark paid</button>` : ""}
          ${b.status === "scheduled" ? `<button class="btn btn-dark btn-sm" data-collect="${b.id}">Verify & collect</button>` : ""}
          ${b.status === "collected" ? `<button class="btn btn-primary btn-sm" data-ready="${b.id}">Send report</button>` : ""}
          ${b.status === "ready" && b.report?.dataUrl ? `<a class="btn btn-ghost btn-sm" href="${b.report.dataUrl}" download="${esc(b.report.fileName)}">Report file</a>` : ""}
        </div></td>
      </tr>`;
    }).join("");
  }

  /* ---------- actions ---------- */
  function modal(html) { $("#modal-card").innerHTML = html; $("#modal").hidden = false; }
  function closeModal() { $("#modal").hidden = true; }
  $("#modal").addEventListener("click", (e) => { if (e.target.id === "modal" || e.target.closest("[data-close]")) closeModal(); });

  document.addEventListener("click", (e) => {
    const r = e.target.closest("[data-range]");
    if (r) { range = r.dataset.range; $$("[data-range]").forEach((x) => x.classList.toggle("on", x === r)); return render(); }
    const p = e.target.closest("[data-paid]");
    if (p) {
      const b = DB.getBooking(p.dataset.paid);
      modal(`<div class="m-head"><h3>Payment received?</h3><button class="icon-btn" data-close>${icon("x")}</button></div>
        <div class="m-body"><p class="muted">Confirm you received <b>${inr(b.total)}</b> from <b>${esc(b.name)}</b> for ${esc(b.id)}.</p>
        <div class="m-actions"><button class="btn btn-ghost" data-close>Not yet</button><button class="btn btn-primary" data-paid-ok="${b.id}">Yes, mark paid</button></div></div>`);
      return;
    }
    const pk = e.target.closest("[data-paid-ok]");
    if (pk) {
      const b = DB.getBooking(pk.dataset.paidOk); closeModal();
      DB.updateBooking(b.id, { paid: true, payMethod: "at-lab-paid", paidAt: Date.now() });
      DB.notify(b.phone, "Payment received", `We received ${inr(b.total)} at the lab for booking ${b.id}. Thank you.`, "paid");
      textPatient("paid", b, { total: b.total });
      toast("Marked as paid"); return render();
    }
    const c = e.target.closest("[data-collect]");
    if (c) {
      const b = DB.getBooking(c.dataset.collect);
      modal(`<div class="m-head"><h3>Verify ${esc(b.name)}</h3><button class="icon-btn" data-close>${icon("x")}</button></div>
        <form class="m-body" id="verify-form">
          <p class="muted">Ask the patient for the 4-digit visit code from their SMS / My bookings page.</p>
          <label class="field"><span>Visit code</span><input id="vcode" inputmode="numeric" maxlength="4" autocomplete="off" style="font-size:1.6rem;letter-spacing:.4em;text-align:center" required><small class="err" id="vcode-err"></small></label>
          ${!b.paid ? `<div class="note warn">${icon("wallet")}<span>Not paid yet. Collect ${inr(b.total)} at the counter.</span></div>` : ""}
          <button class="btn btn-dark btn-block">${icon("drop")} Sample collected, start the ${b.reportHours} hour report clock</button>
        </form>`);
      setTimeout(() => $("#vcode").focus(), 50);
      $("#verify-form").addEventListener("submit", (ev) => {
        ev.preventDefault();
        if ($("#vcode").value !== b.visitCode) { $("#vcode-err").textContent = "Code doesn’t match this booking."; return; }
        const now = Date.now(), eta = now + b.reportHours * 3600e3;
        DB.updateBooking(b.id, { status: "collected", collectedAt: now, reportEta: eta });
        DB.notify(b.phone, "Sample collected", `Your sample for ${b.id} was collected at ${fmtTime(now)}. Your report will be ready by ${fmtTime(eta)}.`, "collected");
        textPatient("collected", b, { at: now, eta });
        closeModal(); toast("Sample collected. Patient notified."); render();
      });
      return;
    }
    const rd = e.target.closest("[data-ready]");
    if (rd) {
      const b = DB.getBooking(rd.dataset.ready);
      modal(`<div class="m-head"><h3>Send report</h3><button class="icon-btn" data-close>${icon("x")}</button></div>
        <form class="m-body" id="ready-form">
          <p class="muted"><b>${esc(b.name)}</b> · ${b.tests.map((id) => esc(tname(id))).join(", ")}</p>
          <label class="upload-zone">${icon("upload")}<b id="file-label">Attach report PDF or photo</b><span class="small muted">Optional · up to 1.5 MB in this demo</span><input type="file" id="rfile" accept="application/pdf,image/*" hidden></label>
          <label class="field"><span>Note to patient (optional)</span><input id="rnote" placeholder="e.g. Please show this report to your doctor"></label>
          <button class="btn btn-primary btn-block">${icon("send")} Mark ready & notify patient</button>
        </form>`);
      let file = null;
      $("#rfile").addEventListener("change", (ev) => { file = ev.target.files[0]; $("#file-label").textContent = file ? file.name : "Attach report PDF or photo"; });
      $("#ready-form").addEventListener("submit", (ev) => {
        ev.preventDefault();
        const done = (report) => {
          const saved = DB.updateBooking(b.id, { status: "ready", readyAt: Date.now(), report });
          if (!saved) { toast("Storage is full. Try a smaller file."); return; }
          DB.notify(b.phone, "Report ready", `Your lab report for ${b.id} is ready. Open “My reports” on ${C.brand} to view and download it.`, "ready");
          textPatient("ready", b);
          closeModal(); toast("Report sent. Patient notified."); render();
        };
        const note = $("#rnote").value.trim();
        if (!file) return done({ note });
        if (file.size > 1.5 * 1024 * 1024) { toast("File too large (max 1.5 MB in demo)"); return; }
        const fr = new FileReader();
        fr.onload = () => done({ note, fileName: file.name, type: file.type, dataUrl: fr.result });
        fr.readAsDataURL(file);
      });
    }
  });
  $("#desk-q").addEventListener("input", (e) => { q = e.target.value; render(); });

  /* ---------- live: new bookings from the patient site ---------- */
  window.addEventListener("storage", (e) => {
    if (e.key !== DB.prefix + "bookings") return;
    const all = DB.bookings(), fresh = all.filter((b) => !known.has(b.id));
    fresh.forEach((b) => { known.add(b.id); toast(`New booking: ${b.name}, ${fmtDate(b.slot)} ${fmtTime(b.slot)}, ${b.tests.map(tname).join(", ")}`); });
    if (fresh.length) chime();
    render(fresh.map((b) => b.id));
  });
  setInterval(() => render(), 60000);
})();
