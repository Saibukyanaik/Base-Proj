# LabSetu: lab test booking website (Narasaraopet)

A website for a third-party lab-booking service. Patients log in with their phone number and an OTP, choose tests (sugar, blood, thyroid, packages…), pay online or at the lab, pick a visit time, and get their report within 2 hours. The partner lab sees who is coming today on its own desk page.

**To try it:** open `index.html` in a browser. No install is needed. The lab's page is `lab.html` (demo PIN `2580`).

## What's inside

| Patient site (`index.html`) | |
|---|---|
| Login | Phone number → 6-digit OTP (auto-fill, paste, resend timer, expiry, 5-try limit) → first-time users set their name |
| Header | Logo, menu, cart, notification bell, and a **profile button in the top-right** with a dropdown |
| Home | Animated welcome (“Good morning, Ravi”), how it works, **our services**, popular tests, health packages, pay-now vs pay-later, photo gallery, map, FAQ |
| Tests & Prices | 33 tests + 5 packages with prices, fasting info, report time, search and category filters |
| Booking | Cart → **Continue with payment** (visit from **2 h**) or **Continue without payment** (visit from **4 h**) → pick a slot → (pay) → confirmation with a 4-digit **visit code**, SMS, add-to-calendar |
| My bookings | Live status timeline (Booked → Sample given → Report ready), countdowns, cancel |
| My reports | Reports sent by the lab (view/download) + a personal locker to upload old reports/prescriptions |
| Profile | Name, username, email, phone (verified), gender, date of birth/age, **blood group, height, weight, BMI**, conditions, allergies, medicines, address, emergency contact, profile-completeness ring |
| Notifications | All SMS-style updates (booking, sample collected, report ready, payment) |
| Chatbot | Bottom-right corner: test prices, booking help, fasting rules, report status, timings, location, hand-off to call/WhatsApp |

| Lab desk (`lab.html`) | |
|---|---|
| Today / upcoming / all visits | Patient name, phone, age, blood group, conditions, tests, payment status |
| Live alerts | New bookings pop up instantly with a sound |
| Verify & collect | Checks the patient's visit code, then starts the 2-hour report clock and notifies the patient |
| Send report | Attach a PDF/photo and a note; the patient is notified and can download it |
| Mark paid | For pay-at-lab patients |

## Design system

The site follows the owner's landing-page design rules (`SKILL.md`, "landing-page-design"):
* **Type:** one typeface (Geist), no italics, weights up to semibold. Font sizes come only from named text styles (`--heading-1` … `--caption-5` in `css/style.css`), which sit on the Tailwind type scale.
* **Spacing and corners:** spacing only from the `--s-*` tokens (2 to 96 px). Corner sizes only from the `--r-*` tokens (Tailwind radii).
* **Colour:** flat dark backgrounds only from `#000000`, `#131209`, `#181818`, `#1F1F1F`, `#272727` and `#313131`, with gold (`#D8B878`) as the accent. The one gradient is the white-to-grey hero heading text.
* **Motion:** one curve, `cubic-bezier(0.22, 1, 0.36, 1)`, at 500 ms for movement and 300 ms for colour. Only transform and opacity animate. Scroll reveals rise 32 px. Reduced motion is respected.
* **Layout:** a floating, centred navigation bar with a full-height phone menu. One primary action ("Book a test") in each hero. A word-by-word tagline section, a final call to action, Privacy and Terms pages, and a branded 404 page.
* **Icons:** Phosphor (MIT).
* **Placeholders:** text in `{{ }}` (support phone, email, street address, partner lab name, business name, dates) marks facts the owner still has to supply. Change them in `js/data.js` and on the Privacy and Terms pages.

## Customise

* **Name, address, phone, WhatsApp, lab hours, 2 h / 4 h rules, desk PIN:** edit `LAB_CONFIG` at the top of `js/data.js`.
* **Tests and prices:** edit `LAB_TESTS` in `js/data.js`. The prices there are typical local rates, so replace them with your lab's rate card.
* **Lab photos:** put `lab-1.jpg` … `lab-6.jpg` in `images/gallery/` (see the README there). Empty spaces show a placeholder until you add them.
* **Colours / fonts:** CSS variables at the top of `css/style.css`.

## Real OTP by SMS (SMS Gateway for Android)

The login OTP can be sent as a real SMS from **your own Android phone and SIM** using the free, open-source [SMS Gateway for Android](https://github.com/capcom6/android-sms-gateway) app. The small server in `server/` creates the OTP, asks the phone to send it, and checks the code. The phone's password never reaches the browser.

**1. Set up the phone**
1. Install *SMS Gateway for Android* on a spare Android phone with an active SIM (from [its releases page](https://github.com/capcom6/android-sms-gateway/releases) or the Play Store) and allow the SMS permission.
2. Choose one mode:
   * **Cloud server** (easiest, works from anywhere): turn on *Cloud Server* and tap *Start Service*. Note the **username and password** shown.
   * **Local server** (phone and computer on the same Wi-Fi): turn on *Local Server* and tap *Start Service*. Note the phone's **local IP**, username and password.
3. Keep the phone charged, online and with the app running. Turn off battery optimisation for the app.

**2. Configure the server**
```bash
cd lab-website/server
cp .env.example .env
```
Edit `.env`:
* `SMSGATE_USERNAME` / `SMSGATE_PASSWORD`: from the app.
* `SMSGATE_URL`: keep `https://api.sms-gate.app/3rdparty/v1` for cloud mode, or use `http://<phone-ip>:8080` for local mode.
* `OTP_SECRET`: a long random string (the file shows a command to make one).
* `WEB_OTP_DOMAIN` (optional): your site's domain, so Android Chrome can auto-fill the OTP.

**Check the phone works first** (sends one SMS to your number and shows its progress):
```bash
node lab-website/server/send-test-sms.js 98XXXXXXXX
```

**3. Start it** (Node.js 18 or newer, no `npm install` needed)
```bash
node lab-website/server/server.js
```
Open `http://localhost:8080`. The login now sends a real SMS, and the yellow demo note disappears. To test without sending SMS, set `OTP_DEMO=1`, which shows the code on screen.

**Built-in protection:** OTPs expire after 5 minutes and can be used only once. There's a 30-second resend wait, a limit of 5 OTPs per number per hour (and per IP address), and a lock after 5 wrong tries. Codes are stored only as hashes and are never written to the log.

Opened without the server (double-clicking `index.html`, or the preview link), the site falls back to the on-screen demo OTP.

### Easiest: the setup page (`/admin.html`)

Open `https://<your-site>/admin.html` and enter your **setup key**. Then type the SMS Gateway username and password, a lab desk PIN and your lab's name, and tap **Save & check login**:
* The server checks the login with SMS Gateway, then stores it privately. It's never shown again.
* The page shows whether your phone is online.
* **Send test SMS** confirms a real message reaches your phone.

No hosting settings or `.env` file are needed. Only the key's SHA-256 fingerprint is in the code (`ADMIN_KEY_HASH` in `netlify/functions/api.mjs`). To use the page on your own computer, set `ADMIN_KEY_HASH` in `server/.env`. Values set as hosting environment variables always override the page.

### Online on Netlify (no computer needed)

The same API also runs as a Netlify Function (`netlify/functions/api.mjs`), with its state kept in Netlify Blobs.
1. Create a Netlify project from this repo with **Base directory** `lab-website`. The build command and the publish folder come from `netlify.toml`.
2. In **Project configuration → Environment variables**, add these (scope: Functions):
   * `SMSGATE_USERNAME`, `SMSGATE_PASSWORD`
   * `OTP_SECRET`: a long random string (optional when you use the setup page, which creates one)
   * `LAB_PIN`, `PARTNER_LAB`, and `SITE_URL` (your Netlify address)
3. Deploy, and make sure the site is public (not behind Netlify team login), so that patients can open it.

### Booking and report SMS

The same phone also texts patients at each step:

| When | Sent by | Example SMS |
|---|---|---|
| Booking confirmed | patient's browser, after booking | `LabSetu: Booking LS261129-9474 confirmed. Visit Partner Diagnostic Lab, Narasaraopet on Sun, 29 Nov, 6:00 PM. Visit code 9603. Paid Rs 860.` |
| Booking cancelled | patient's browser | `LabSetu: Booking LS261129-9474 is cancelled. Your Rs 860 will be refunded in 3-5 working days.` |
| Payment received at the counter | lab desk, "Mark paid" | `LabSetu: Payment of Rs 250 received for LS261129-3025. Thank you!` |
| Sample collected | lab desk, "Verify & collect" | `LabSetu: Sample for LS261129-9474 collected at 6:05 PM. Your report will be ready by 8:05 PM.` |
| Report ready | lab desk, "Send report" | `LabSetu: Your lab report for LS261129-9474 is ready. Open My Reports at https://labsetu.in to view it.` |

To turn it on, set `LAB_PIN` in `server/.env`. The lab desk then logs in with that PIN, which the server checks; the demo PIN in `js/data.js` stops working. Optionally set `PARTNER_LAB` and `SITE_URL` too.

**Safeguards:**
* The server writes every message from a fixed template and only accepts checked booking details (ID, time, 4-digit code, amount). Nobody can use your SIM to send their own text.
* Patients can text only their own OTP-verified number.
* Only a desk that logged in with `LAB_PIN` can text other numbers. PIN guessing locks out for 15 minutes after 5 wrong tries.
* Each number gets at most 10 of these SMS per hour (`NOTIFY_MAX_PER_HOUR`).
* Messages use plain characters ("Rs", not "₹"), so each one fits in a single SMS.

## Before going live (important)

This version saves everything **in the browser** (localStorage), so it works with no server and is good for demos and design review. Real patients need a small backend:

1. **SMS OTP:** done. Use the `server/` setup above with SMS Gateway for Android. For high volumes, a bulk SMS provider with a DLT-registered sender ID is more reliable than one phone.
2. **Payments:** use a payment gateway (e.g. Razorpay, PhonePe, Cashfree) and confirm payments on the server.
3. **Database + login sessions:** store users, bookings and reports on the server so the lab sees bookings from every phone, not just the same browser.
4. **Report files:** store them in private cloud storage with time-limited download links.
5. **Lab desk login:** replace the PIN with proper staff accounts.
6. Medical data is sensitive. Use HTTPS, follow India's DPDP Act, and add a privacy policy.

All data access goes through `js/store.js` (`window.DB`), so you can swap these functions for API calls without touching the rest of the site.
