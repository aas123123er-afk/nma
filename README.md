# NMA Skin Type Assessment — Technical Documentation

Version: v2 · December 2026 · Arabic RTL · mobile-first · no build step (plain HTML/CSS/JS)

> **What this site is for:** a customer in an NMA branch scans one QR code, answers a short questionnaire
> about their face or body, and shows the result screen to a customer-service employee, who then picks
> the right product. The site does **not** sell or recommend specific products.

---

## 1. What changed in v2
| Change | Why |
|---|---|
| Live camera analysis **removed** (`camera.js`, `vendor/face-api.js`, `models/`) | It could never output a skin type, and its instructions (washed face, daylight window) are impossible in a store. Also removes the heaviest files and most privacy questions. |
| Product module **removed** (`products.js`, `products.json`) | Customer-service staff choose the product, not the site. |
| Result screen: type + T-zone pores large on top, then an always-visible line for sensitivity (and acne for face) | This is what the employee needs at a glance. |
| All detailed numbers, regions, confidence and care tips collapsed under «عرض التفاصيل» | Result page went from ~12 phone screens to ~2 when closed. |
| Line «ورِّ هذي الشاشة لموظف خدمة العملاء» on the result | Tells the customer what to do next. |
| Disclaimer no longer mentions the camera | The camera is gone. |
| Fonts self-hosted (`fonts/`, Arabic + Latin subsets, `font-display:swap`, 2 preloads) | No request to Google; the site makes **zero** third-party requests. |
| Favicon, Apple touch icon, Open Graph image (`og-image.jpg`) | Proper tab icon and a branded preview when the link is shared. |
| Old `#camera` / `#camera-result` links redirect to `#home` | In case an old link is shared. |

## 2. Files
```
index.html        page shell, all CSS (design tokens in :root), static sections, meta/OG tags
app.js            hash router (#home #face #body #face-result #body-result), UI, result screens
engine.js         questionnaire data (exact Arabic text) + scoring engines (face, pores, body) + care tips
icons.js / icons/ 20 custom icons (window.nmaIcon); some (camera, shine…) are now unused but harmless
fonts/            IBM Plex Sans Arabic 400–700 + Noto Kufi Arabic 500/700 (woff2, OFL licence files included)
favicon.svg, apple-touch-icon.png, og-image.jpg
```
`engine.js` still contains a `PRODUCTS`/`CAT` category map used by the care tips; nothing loads product data.

### Deploying
- Any static host (Netlify / Cloudflare Pages for the demo; a company subdomain such as `skin.nma.com.sa` for launch). Upload the folder as-is.
- **Before printing QR codes:** set the final domain and make `og:image` in `index.html` an absolute URL (WhatsApp ignores relative ones).
- QR target: the site root (`index.html`), which shows the two choices: face or body.
- Answers are stored only in `localStorage["nma-assess-v1"]` on the customer's own phone. No network calls.

---

## 3. Questionnaire scoring engine (`engine.js`)

### Model
- Each question has relevance weights per dimension: `q.w = {dim: weight}`.
- Each answer has values 0–1 per dimension: `o.v`. Missing value = 0 (evidence *against*).
- `o.only` limits which dimensions an answer speaks to; `o.x` adds extra evidence; `o.unknown` ("ما أدري") counts for nothing and lowers confidence.
- **Indicator % = Σ(weight × value) ÷ Σ(weight)** over the answered questions that speak to that dimension. Indicators are independent and never forced to sum to 100.
- Regional evidence: `o.r = [[regions], {dim: value}, weight, direct?]`. A region only gets a number with enough **direct** evidence; indirect evidence ("most of my body is dry") produces a hint, never a number.

### Face dimensions
oil · dry · combo · normal · sens · acne · dehyd (dehydration) · + regional oil/dry/acne for forehead, nose, chin, cheeks.

### Rules from the spec and where they are enforced
| Rule | Implementation |
|---|---|
| Sensitivity is separate | `sensFrom()` — never a skin type. Face needs ≥2 signals, body ≥3 for "clear"; a single signal shows "إشارة وحدة بس" and is not classified. |
| Dryness ≠ dehydration | Separate `dry` and `dehyd` dimensions with different questions; oily + tight during the day = oily-dehydrated, not a contradiction. |
| Acne ≠ oily | Q5 (acne) does not feed `oil` (tested: normal skin + many pimples → normal). |
| Sun ≠ skin type | Body Q9 only feeds `sun`. |
| Oily ≠ enlarged pores | Pores have their own engine (`assessPores`); tested: oily + small pores and oily + prominent pores. |
| Contradictions reduce confidence | Explicit rules `FACE_CONTRA`, `BODY_CONTRA`, `PORE_CONTRA`; −25 confidence each, confidence capped at 70%; ≥2 (or 1 with conflicting regions) → "نتيجة غير مؤكدة". |
| Never invent missing info | Regions without evidence → "نحتاج معلومات أكثر عن هذه المنطقة". Confidence never above 95%. |

### Pore engine
Single dimension (pore visibility) with per-region scores. "Dots inside the pores" (Q12-B) → note about blackheads/sebaceous filaments, **no size evidence**. "Dry/tight" (Q15-D) → describes the surface, no size evidence. ≥2 contradictions or <2 informative answers → "نحتاج معلومات أكثر عن المسام" with no numbers.

---

### 3a. Short merged face form (v2.1)
The face test is now **one flow of 11 questions** instead of 9 + a pore intro + 6 (15).
Question and answer texts are unchanged; only the selection and order changed.

| Kept | Dropped (why) |
|---|---|
| f1 after washing, f3 during the day, f8 sun/heat, f6 cheeks vs T-zone, f5 acne, f7 + f9 sensitivity | f2 on waking (repeats f1), f4 moisturiser (least informative in simulation) |
| p6 T-zone look, p1 pores in mirror, p2 where, p3 nose close-up | p4 oil-linked (only fed a tip), p5 cheeks (outside the T-zone) |

Order: f1 → f3 → f8 → f6 → p6 → p1 → p2 → p3 → f5 → f7 → f9 (`FACE_FLOW` in `engine.js`).
Sensitivity still needs 2 signals, so both sensitivity questions stay. Contradiction rules were remapped by question id;
FC1 (f1 vs f2) and PC5 (cheeks) were removed because their questions are gone.

**How the set was chosen** (`tools/sim.js` against `tools/engine-v1.js`, 50,000 simulated customers per run; each answers "in character" with a set probability):

| Answer consistency | Skin type matches the simulated truth (full → short) | T-zone pores (full → short) | Same skin type as the full form |
|---|---|---|---|
| 90% | 95.6% → 97.2% | 79.6% → 72.2% | 94.8% |
| 80% | 90.7% → 92.1% | 74.1% → 68.9% | 87.7% |
| 70% | 84.2% → 84.5% | 67.8% → 61.8% | 81.9% |

Sensitivity result: identical to the full form in 100% of cases. Read these numbers as "the short form keeps the full form's
behaviour", **not** as real-world accuracy: the simulated customers follow the same assumptions as the engine.
Real accuracy needs real customers whose skin type an expert has confirmed. Note the short form shows "نتيجة غير مؤكدة" less often
(fewer cross-check questions), so contradictions are caught a little less.

---

## 4. Testing (v2)
Automated in Chromium at 375 px phone width (Playwright):

| Test | Result |
|---|---|
| Every view (home, face, body, tissue, old `#camera` link) | No horizontal overflow; `#camera` redirects to home |
| Face questionnaire end-to-end (11 screens, merged), two answer patterns | Result shows type + pores on top, sensitivity + acne line, details collapsed |
| Body questionnaire end-to-end | Result shows type + sensitivity line, no duplicate sensitivity chip |
| Result page height | ~1,500 px closed vs ~8,900 px before |
| Console errors | None |
| Third-party network requests | None (fonts are local) |
| Fonts | All 6 faces load from `fonts/` |
| Dark mode home | Renders correctly |

The scoring engine (`engine.js`) was not changed in v2, so the v1 engine scenarios still apply
(oily+small pores, oily+prominent pores, combination, dry+sensitivity, conflicting, acne-only, body regions).

**Not tested yet (do before launch):** a real iPhone (Safari) and a real Android phone, and 3–5 real customers timed
on the face questionnaire (target: under 3 minutes).
