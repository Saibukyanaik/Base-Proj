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

## Customise

* **Name, address, phone, WhatsApp, lab hours, 2 h / 4 h rules, desk PIN:** edit `LAB_CONFIG` at the top of `js/data.js`.
* **Tests and prices:** edit `LAB_TESTS` in `js/data.js`. The prices there are typical local rates, so replace them with your lab's rate card.
* **Lab photos:** put `lab-1.jpg` … `lab-6.jpg` in `images/gallery/` (see the README there). Empty spaces show a placeholder until you add them.
* **Colours / fonts:** CSS variables at the top of `css/style.css`.

## Before going live (important)

This version saves everything **in the browser** (localStorage), so it works with no server and is good for demos and design review. Real patients need a small backend:

1. **SMS OTP:** send OTPs from a server through an SMS provider (e.g. MSG91, Twilio, Firebase Phone Auth) with a DLT-registered sender ID. Remove the on-screen “demo SMS”. Never generate OTPs in the browser.
2. **Payments:** use a payment gateway (e.g. Razorpay, PhonePe, Cashfree) and confirm payments on the server.
3. **Database + login sessions:** store users, bookings and reports on the server so the lab sees bookings from every phone, not just the same browser.
4. **Report files:** store them in private cloud storage with time-limited download links.
5. **Lab desk login:** replace the PIN with proper staff accounts.
6. Medical data is sensitive. Use HTTPS, follow India's DPDP Act, and add a privacy policy.

All data access goes through `js/store.js` (`window.DB`), so you can swap these functions for API calls without touching the rest of the site.
