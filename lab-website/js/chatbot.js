/* ==========================================================================
   Setu Assistant – rule-based help chat (bottom-right corner).
   Answers common questions instantly; hands off to a human by phone/WhatsApp.
   To use an AI model instead, send the user's text to your backend in reply().
   ========================================================================== */
(function () {
  const C = window.LAB_CONFIG, T = window.LAB_TESTS, A = window.LabApp;
  const $ = (s) => document.querySelector(s);
  const fab = $("#chat-fab"), panel = $("#chat"), body = $("#chat-body"), chips = $("#chat-chips"), form = $("#chat-form"), input = $("#chat-text");
  let started = false;

  const CHIPS = ["Sugar test price", "How to book?", "Pay now vs later", "Report status", "Fasting rules", "Lab timings", "Location", "Talk to a person"];
  const STOP = new Set("what is the a an of for to how much price cost rate test tests please i my me can do does you want need book check about tell give show with and or in on at is are".split(" "));

  function open() {
    panel.hidden = false; fab.classList.add("open", "seen");
    if (!started) { started = true; greet(); }
    setTimeout(() => input.focus(), 250);
  }
  function close() { panel.hidden = true; fab.classList.remove("open"); }
  fab.addEventListener("click", () => (panel.hidden ? open() : close()));
  $("#chat-close").addEventListener("click", close);
  chips.innerHTML = CHIPS.map((c) => `<button type="button">${c}</button>`).join("");
  chips.addEventListener("click", (e) => { const b = e.target.closest("button"); if (b) send(b.textContent); });
  form.addEventListener("submit", (e) => { e.preventDefault(); const v = input.value.trim(); if (v) { input.value = ""; send(v); } });
  body.addEventListener("click", (e) => {
    const add = e.target.closest("[data-chat-add]");
    if (add) { A.toggleCart(add.dataset.chatAdd); const on = A.cart().includes(add.dataset.chatAdd); add.classList.toggle("added", on); add.textContent = on ? "Added ✓" : "Add"; return; }
    const go = e.target.closest("[data-chat-go]");
    if (go) { const h = go.dataset.chatGo; if (h === "cart") A.openCart(); else if (h === "checkout") A.startCheckout(); else A.go(h); if (innerWidth < 720) close(); }
  });

  function add(html, who = "bot") {
    const m = document.createElement("div"); m.className = "msg " + who; m.innerHTML = html;
    body.appendChild(m); body.scrollTop = body.scrollHeight;
  }
  function typing(cb, ms = 550 + Math.random() * 500) {
    const t = document.createElement("div"); t.className = "msg bot typing"; t.innerHTML = "<i></i><i></i><i></i>";
    body.appendChild(t); body.scrollTop = body.scrollHeight;
    setTimeout(() => { t.remove(); cb(); }, ms);
  }
  function greet() {
    const u = A.user(); const n = u ? u.name.split(" ")[0] : "there";
    typing(() => add(`Hi ${A.esc(n)} 👋 I’m Setu, your lab assistant. I can tell you test prices, help you book, explain fasting rules and check your report status. What do you need?`), 400);
  }
  function send(text) { add(A.esc(text), "me"); typing(() => add(reply(text))); }

  const testRow = (t) => {
    const on = A.cart().includes(t.id);
    return `<div class="m-test"><span>${A.esc(t.name)}<br><b>${A.inr(t.price)}</b>${t.fasting ? ` · ${t.fasting}h fasting` : ""}</span><button data-chat-add="${t.id}" class="${on ? "added" : ""}">${on ? "Added ✓" : "Add"}</button></div>`;
  };
  const btns = (list) => `<div class="m-btns">${list.map(([l, h]) => h.startsWith("http") || h.startsWith("tel:") ? `<a href="${h}" target="_blank" rel="noopener">${l}</a>` : `<button data-chat-go="${h}">${l}</button>`).join("")}</div>`;
  const isPh = (v) => /\{\{.*\}\}/.test(String(v || ""));
  // only offer call / WhatsApp buttons once real numbers are set in js/data.js
  const contactBtns = () => [...(!isPh(C.phone) ? [["📞 Call " + C.phone, "tel:" + C.phone.replace(/\s/g, "")]] : []), ...(C.whatsapp ? [["💬 WhatsApp", "https://wa.me/" + C.whatsapp]] : [])];
  const has = (s, words) => words.some((w) => new RegExp("\\b" + w, "i").test(s));

  function findTests(s) {
    const words = s.toLowerCase().replace(/[^a-z0-9 ]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.has(w));
    if (!words.length) return [];
    return T.map((t) => {
      const hay = (t.name + " " + t.keys).toLowerCase();
      const score = words.reduce((sc, w) => sc + (hay.includes(w) ? (t.id === w ? 5 : 2) : 0), 0);
      return { t, score };
    }).filter((x) => x.score > 0).sort((a, b) => b.score - a.score || (a.t.cat === "packages") - (b.t.cat === "packages")).slice(0, 5).map((x) => x.t);
  }

  function reply(raw) {
    const s = raw.toLowerCase();
    const u = A.user();

    if (has(s, ["hi", "hello", "hey", "namaste", "namaskaram", "good morning", "good evening"]) && s.length < 25)
      return `Hello 😊 Ask me about a test (for example “HbA1c price”), booking, payment or your report.`;

    if (has(s, ["human", "person", "agent", "call", "support", "whatsapp", "talk", "complain", "problem", "issue", "help me"]))
      return `Sorry for the trouble. You can reach our team at <b>${A.esc(C.phone)}</b>.${contactBtns().length ? btns(contactBtns()) : ""}<br><span class="tiny">We’re available every day, ${A.hourLabel(C.hours.open)} to ${A.hourLabel(C.hours.close)}.</span>`;

    if (has(s, ["report", "result", "status", "ready"])) {
      const bks = A.bookings().filter((b) => b.status !== "cancelled");
      if (!bks.length) return `You don’t have any bookings yet. Once you give a sample, your report is ready within ${C.reportHours} hours and I’ll show the status here.${btns([["Book a test", "#tests"]])}`;
      const b = bks[0];
      const names = b.tests.map((id) => A.testById(id)?.name).join(", ");
      const st = {
        scheduled: `is <b>booked</b> for <b>${A.fmtWhen(b.slot)}</b>. Visit code: <b>${b.visitCode}</b>. Report will be ready within ${b.reportHours}h after your sample.`,
        collected: `: sample collected ✅. Report expected by <b>${A.fmtWhen(b.reportEta)}</b>.`,
        ready: `: <b>your report is ready</b> 🎉`,
      }[b.status];
      return `Your latest booking <b>${b.id}</b> (${A.esc(names)}) ${st}${btns(b.status === "ready" ? [["Open my reports", "#reports"]] : [["My bookings", "#bookings"]])}`;
    }

    if (has(s, ["pay", "payment", "upi", "cash", "without", "later", "card", "refund"]))
      return `You have two options when booking:<br>• <b>Continue with payment</b>: pay online now and visit the lab from <b>${C.paidLeadHours} hours</b> after booking.<br>• <b>Continue without payment</b>: pay at the lab counter and visit from <b>${C.unpaidLeadHours} hours</b> after booking.<br>Online payments for cancelled visits are refunded to the same account.${btns([["Go to cart", "cart"]])}`;

    if (has(s, ["fast", "empty stomach", "eat", "food", "breakfast", "water"]))
      return `🍽️ <b>Fasting guide</b><br>• <b>FBS (fasting sugar)</b>: no food for 10 hours. Water is fine.<br>• <b>Lipid profile</b> & most packages: 10 to 12 hours fasting.<br>• <b>PPBS (post lunch sugar)</b>: come exactly 2 hours after your meal.<br>• <b>HbA1c, RBS, CBP, Thyroid</b>: no fasting needed.<br>Take your regular medicines unless your doctor says otherwise.`;

    if (has(s, ["time", "timing", "open", "close", "hours", "sunday", "holiday", "when"]) && !has(s, ["report"]))
      return `🕖 The lab is open <b>every day, ${A.hourLabel(C.hours.open)} to ${A.hourLabel(C.hours.close)}</b>.<br>The next slot you can book right now is <b>${A.fmtWhen(A.slotPlan(true).first)}</b> (if you pay online) or <b>${A.fmtWhen(A.slotPlan(false).first)}</b> (pay at lab).`;

    if (has(s, ["where", "location", "address", "map", "direction", "narasaraopet", "reach"]))
      return `📍 <b>${A.esc(C.partnerLab)}</b><br>${A.esc(C.address)}${btns([["Open in Maps", "https://www.google.com/maps/search/?api=1&query=" + encodeURIComponent(isPh(C.address) ? C.city + ", " + C.district : C.address)], ["Contact section", "#contact"]])}`;

    if (has(s, ["cancel", "reschedule", "change time", "change slot"]))
      return `You can cancel any upcoming visit from <b>My bookings</b>. To change the time, cancel and book a new slot. It only takes a minute.${btns([["My bookings", "#bookings"]])}`;

    if (has(s, ["profile", "blood group", "account", "name", "email", "height", "weight", "username"]))
      return `You can update your name, username, email, blood group, height, weight and more in your profile (the round button at the top right).${btns([["Open my profile", "#profile"]])}`;

    if (has(s, ["book", "appointment", "slot", "schedule", "how to", "visit"]))
      return `Booking takes under a minute:<br>1️⃣ Add tests from <b>Tests & prices</b><br>2️⃣ Open the cart → <b>Book a lab visit</b><br>3️⃣ Choose pay now (visit from ${C.paidLeadHours}h) or pay at lab (visit from ${C.unpaidLeadHours}h)<br>4️⃣ Pick a time. You’ll get an SMS with your visit code.${btns([["Browse tests", "#tests"], ...(A.cart().length ? [["Checkout now", "checkout"]] : [])])}`;

    if (has(s, ["package", "full body", "checkup", "check up"])) {
      const p = T.filter((t) => t.cat === "packages");
      return `Our health packages:<div class="m-list">${p.map(testRow).join("")}</div>`;
    }

    if (has(s, ["sugar", "diabetes", "glucose", "diabetic"])) {
      const list = T.filter((t) => t.cat === "diabetes" || t.id === "pkg-diabetes");
      return `Here are our sugar / diabetes tests:<div class="m-list">${list.map(testRow).join("")}</div><span class="tiny">Tip: FBS + PPBS + HbA1c together give the full picture.</span>`;
    }

    const found = findTests(s);
    if (found.length) return `Here’s what I found:<div class="m-list">${found.map(testRow).join("")}</div>${btns([["See all tests", "#tests"]])}`;

    if (has(s, ["thank", "thanks", "ok", "okay", "great", "super"]))
      return `You’re welcome. Wishing you good health 🌿`;

    if (has(s, ["pain", "fever", "sick", "symptom", "doctor", "medicine", "normal range", "high", "low"]))
      return `I can’t give medical advice, but I can help you book the tests your doctor suggested. For symptoms or report interpretation, please consult your doctor.${btns([["Fever panel", "#tests"], ...contactBtns()])}`;

    return `Sorry, I didn’t catch that. Try asking things like:<br>• “Thyroid test price”<br>• “Do I need to fast?”<br>• “Is my report ready?”${contactBtns().length ? btns(contactBtns()) : ""}`;
  }
})();
