/* ==========================================================================
   SITE SETTINGS + TEST CATALOGUE
   Edit this file to change the brand name, address, timings and prices.
   ========================================================================== */

window.LAB_CONFIG = {
  brand: "LabSetu",                       // "Setu" = bridge: we connect patients and the lab
  tagline: "Your bridge to trusted lab tests in Narasaraopet",
  city: "Narasaraopet",
  district: "Palnadu District, Andhra Pradesh",
  address: "{{street address}}, Narasaraopet, Andhra Pradesh 522601",       // ← put the real address (text in {{ }} is a placeholder)
  partnerLab: "{{partner lab name}}",                                          // ← the lab you work with
  phone: "{{support phone}}",              // ← support number shown on the site, e.g. "+91 98765 43210"
  whatsapp: "",                           // ← WhatsApp number, country code first, digits only (empty hides WhatsApp links)
  email: "{{support email}}",             // ← support email

  hours: { open: 7, close: 20 },          // lab open 7 AM – 8 PM (24h clock)
  slotMinutes: 30,                        // slot length
  paidLeadHours: 2,                       // paid online  → can visit from 2 hours after booking
  unpaidLeadHours: 4,                     // pay at lab   → can visit from 4 hours after booking
  reportHours: 2,                         // report ready within 2 hours of sample collection

  otpLength: 6,
  otpValidMinutes: 5,
  labDeskPin: "2580",                     // PIN for the lab-partner desk (lab.html) – change it!
  startPage: "about",                     // first page after login: "about" or "home"
  embedMap: true,
  // "About us" section on the home page. Fill in name to show it under the photo; set to null to hide the section.
  about: { photo: "images/founder.webp", width: 1264, height: 848, name: "", role: "Founder, LabSetu" },
  // Offer banner at the top of the home page. Put a new image in images/ and change src, or set to null to hide it.
  promoBanner: { src: "images/promo-banner.webp", width: 1640, height: 924, link: "#tests",
                 alt: "Blood test discount: up to 30% off. Book now." },                         // false = show an "Open in Google Maps" card instead of the embedded map
};

window.LAB_CATEGORIES = [
  { id: "all",       name: "All tests" },
  { id: "packages",  name: "Health packages" },
  { id: "diabetes",  name: "Sugar / Diabetes" },
  { id: "blood",     name: "Blood" },
  { id: "heart",     name: "Heart & cholesterol" },
  { id: "liver",     name: "Liver" },
  { id: "kidney",    name: "Kidney" },
  { id: "thyroid",   name: "Thyroid" },
  { id: "vitamins",  name: "Vitamins & minerals" },
  { id: "fever",     name: "Fever & infection" },
  { id: "urine",     name: "Urine" },
];

/* price = what the patient pays (₹). Indicative local prices – adjust to your lab's rate card.
   fasting = hours of fasting needed (0 = none). reportHours overrides the default 2 h when a test needs longer. */
window.LAB_TESTS = [
  // ---- Sugar / Diabetes
  { id: "fbs",   cat: "diabetes", name: "Fasting Blood Sugar (FBS)", price: 60,  sample: "Blood", fasting: 10, popular: true,
    desc: "Measures blood glucose after an overnight fast. First test for diabetes screening.", keys: "sugar glucose fasting diabetes fbs" },
  { id: "ppbs",  cat: "diabetes", name: "Post Lunch Blood Sugar (PPBS)", price: 60, sample: "Blood", fasting: 0, popular: true,
    desc: "Glucose measured exactly 2 hours after a meal. Visit 2 hours after you eat.", keys: "sugar glucose after food post prandial ppbs plbs diabetes" },
  { id: "rbs",   cat: "diabetes", name: "Random Blood Sugar (RBS)", price: 50, sample: "Blood", fasting: 0,
    desc: "Glucose at any time of the day. A quick check with no preparation.", keys: "sugar glucose random rbs grbs diabetes" },
  { id: "hba1c", cat: "diabetes", name: "HbA1c (3 month average sugar)", price: 350, sample: "Blood", fasting: 0, popular: true,
    desc: "Average blood sugar over the last 2 to 3 months. Key test for diabetes control.", keys: "sugar hba1c glycated haemoglobin average diabetes a1c" },
  { id: "gtt",   cat: "diabetes", name: "Glucose Tolerance Test (GTT)", price: 250, sample: "Blood", fasting: 10,
    desc: "Glucose drink followed by timed samples. Often advised in pregnancy.", keys: "sugar gtt ogtt glucose tolerance pregnancy diabetes" },

  // ---- Blood
  { id: "cbp",   cat: "blood", name: "Complete Blood Picture (CBP / CBC)", price: 250, sample: "Blood", fasting: 0, popular: true,
    desc: "Haemoglobin, RBC, WBC, platelets and more. The most common general test.", keys: "cbc cbp complete blood count haemoglobin hemoglobin wbc rbc platelets anaemia" },
  { id: "hb",    cat: "blood", name: "Haemoglobin (Hb)", price: 60, sample: "Blood", fasting: 0,
    desc: "Checks for anaemia (low blood).", keys: "hb haemoglobin hemoglobin anaemia anemia blood" },
  { id: "esr",   cat: "blood", name: "ESR", price: 80, sample: "Blood", fasting: 0,
    desc: "General marker of inflammation in the body.", keys: "esr inflammation" },
  { id: "plt",   cat: "blood", name: "Platelet Count", price: 100, sample: "Blood", fasting: 0,
    desc: "Important to monitor in dengue and bleeding problems.", keys: "platelet count dengue" },
  { id: "bgrp",  cat: "blood", name: "Blood Group & Rh Typing", price: 80, sample: "Blood", fasting: 0,
    desc: "Find out your blood group (A, B, AB or O) and Rh factor.", keys: "blood group typing rh" },
  { id: "ptinr", cat: "blood", name: "PT / INR", price: 300, sample: "Blood", fasting: 0,
    desc: "Blood clotting time, for patients on blood thinners or before surgery.", keys: "pt inr prothrombin clotting" },

  // ---- Heart
  { id: "lipid", cat: "heart", name: "Lipid Profile (Cholesterol)", price: 450, sample: "Blood", fasting: 12, popular: true,
    desc: "Total cholesterol, HDL, LDL and triglycerides. A heart health check.", keys: "lipid cholesterol hdl ldl triglycerides heart" },
  { id: "crp",   cat: "heart", name: "C Reactive Protein (CRP)", price: 350, sample: "Blood", fasting: 0,
    desc: "Marker of infection and inflammation.", keys: "crp c reactive protein inflammation" },

  // ---- Liver
  { id: "lft",   cat: "liver", name: "Liver Function Test (LFT)", price: 500, sample: "Blood", fasting: 0, popular: true,
    desc: "Bilirubin, SGOT, SGPT, ALP and proteins. A complete liver check.", keys: "lft liver sgpt sgot bilirubin jaundice" },
  { id: "bili",  cat: "liver", name: "Serum Bilirubin", price: 120, sample: "Blood", fasting: 0,
    desc: "Screens for jaundice.", keys: "bilirubin jaundice liver" },
  { id: "hbsag", cat: "liver", name: "HBsAg (Hepatitis B)", price: 250, sample: "Blood", fasting: 0,
    desc: "Screening test for Hepatitis B infection.", keys: "hbsag hepatitis b liver" },

  // ---- Kidney
  { id: "rft",   cat: "kidney", name: "Kidney Function Test (RFT / KFT)", price: 500, sample: "Blood", fasting: 0,
    desc: "Urea, creatinine, uric acid and electrolytes.", keys: "rft kft kidney renal creatinine urea" },
  { id: "creat", cat: "kidney", name: "Serum Creatinine", price: 120, sample: "Blood", fasting: 0, popular: true,
    desc: "Main marker of kidney function.", keys: "creatinine kidney" },
  { id: "urea",  cat: "kidney", name: "Blood Urea", price: 120, sample: "Blood", fasting: 0,
    desc: "Kidney function marker.", keys: "urea bun kidney" },
  { id: "uric",  cat: "kidney", name: "Serum Uric Acid", price: 150, sample: "Blood", fasting: 0,
    desc: "For joint pain and gout.", keys: "uric acid gout joint pain" },
  { id: "elec",  cat: "kidney", name: "Serum Electrolytes (Na, K, Cl)", price: 400, sample: "Blood", fasting: 0,
    desc: "Sodium, potassium and chloride balance.", keys: "electrolytes sodium potassium chloride" },

  // ---- Thyroid
  { id: "tft",   cat: "thyroid", name: "Thyroid Profile (T3, T4, TSH)", price: 450, sample: "Blood", fasting: 0, popular: true,
    desc: "Complete thyroid check.", keys: "thyroid t3 t4 tsh tft" },
  { id: "tsh",   cat: "thyroid", name: "TSH", price: 200, sample: "Blood", fasting: 0,
    desc: "Single thyroid screening test.", keys: "tsh thyroid" },

  // ---- Vitamins
  { id: "vitd",  cat: "vitamins", name: "Vitamin D (25 OH)", price: 1100, sample: "Blood", fasting: 0, reportHours: 6,
    desc: "Bone health, tiredness and body pains.", keys: "vitamin d vit d bone" },
  { id: "vitb12",cat: "vitamins", name: "Vitamin B12", price: 800, sample: "Blood", fasting: 0, reportHours: 6,
    desc: "Nerve health, numbness and tiredness.", keys: "vitamin b12 vit b12 nerve" },
  { id: "iron",  cat: "vitamins", name: "Iron Profile", price: 650, sample: "Blood", fasting: 0,
    desc: "Serum iron, TIBC, transferrin saturation.", keys: "iron ferritin tibc anaemia" },
  { id: "calc",  cat: "vitamins", name: "Serum Calcium", price: 150, sample: "Blood", fasting: 0,
    desc: "Bone and muscle health.", keys: "calcium bone" },

  // ---- Fever
  { id: "widal", cat: "fever", name: "Widal Test (Typhoid)", price: 150, sample: "Blood", fasting: 0,
    desc: "Screening for typhoid fever.", keys: "widal typhoid fever" },
  { id: "dengue",cat: "fever", name: "Dengue NS1 + IgG / IgM", price: 800, sample: "Blood", fasting: 0, popular: true,
    desc: "Detects dengue infection at early and later stages.", keys: "dengue ns1 fever igg igm" },
  { id: "mp",    cat: "fever", name: "Malaria Parasite (Smear / Rapid)", price: 200, sample: "Blood", fasting: 0,
    desc: "Detects malaria.", keys: "malaria mp fever" },
  { id: "typhi", cat: "fever", name: "Typhidot (IgM)", price: 450, sample: "Blood", fasting: 0,
    desc: "Rapid typhoid antibody test.", keys: "typhidot typhoid fever" },

  // ---- Urine
  { id: "cue",   cat: "urine", name: "Complete Urine Examination (CUE)", price: 100, sample: "Urine", fasting: 0, popular: true,
    desc: "Urine infection, sugar and protein check.", keys: "urine cue routine infection" },
  { id: "upt",   cat: "urine", name: "Urine Pregnancy Test", price: 100, sample: "Urine", fasting: 0,
    desc: "Early morning sample preferred.", keys: "pregnancy upt urine" },

  // ---- Packages (includes = ids of tests inside; mrp = sum of individual prices for the "you save" tag)
  { id: "pkg-basic",    cat: "packages", name: "Basic Health Check", price: 799, sample: "Blood + Urine", fasting: 12, popular: true,
    includes: ["cbp", "fbs", "lipid", "creat", "cue"], desc: "Yearly checkup essentials for every adult.", keys: "package basic health checkup" },
  { id: "pkg-diabetes", cat: "packages", name: "Diabetes Care Package", price: 999, sample: "Blood + Urine", fasting: 12, popular: true,
    includes: ["fbs", "ppbs", "hba1c", "creat", "lipid", "cue"], desc: "Everything a diabetic patient should check every 3 months.", keys: "package diabetes sugar" },
  { id: "pkg-fever",    cat: "packages", name: "Fever Panel", price: 1299, sample: "Blood + Urine", fasting: 0,
    includes: ["cbp", "widal", "mp", "dengue", "crp", "cue"], desc: "For fever lasting more than 2 or 3 days.", keys: "package fever dengue typhoid malaria" },
  { id: "pkg-women",    cat: "packages", name: "Women's Wellness", price: 1999, sample: "Blood", fasting: 10, reportHours: 6,
    includes: ["cbp", "tft", "iron", "calc", "vitd", "fbs"], desc: "Thyroid, iron, calcium and vitamin D in one visit.", keys: "package women female wellness" },
  { id: "pkg-full",     cat: "packages", name: "Full Body Checkup", price: 2499, sample: "Blood + Urine", fasting: 12, reportHours: 6, popular: true,
    includes: ["cbp", "fbs", "hba1c", "lipid", "lft", "rft", "tft", "cue", "vitd", "vitb12"], desc: "Our most complete package, with 10 tests in one visit.", keys: "package full body checkup complete" },
];

window.LAB_GALLERY = [
  { src: "images/gallery/lab-1.jpg", caption: "Sample collection room" },
  { src: "images/gallery/lab-2.jpg", caption: "Blood sample collection" },
  { src: "images/gallery/lab-3.jpg", caption: "Analyzers & equipment" },
  { src: "images/gallery/lab-4.jpg", caption: "Sample tubes" },
  { src: "images/gallery/lab-5.jpg", caption: "Reception & waiting area" },
  { src: "images/gallery/lab-6.jpg", caption: "Hygiene & safety" },
];
