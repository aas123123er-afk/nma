/* NMA — example product suggestions (Dec 2026, requested by Shiban).
   Product names come ONLY from the list Shiban supplied (منتجات.txt + approved edits). Never add a product,
   price, size or claim that is not in that list.

   Each product:
     b     brand (display)          own   true = NMA's own brand (shown first, max 2 per category)
     n     name exactly as supplied
     c     categories it can appear in (see CATS)
     t     face/body types it fits. Face: oily combo dry normal. Body: light (lotion) / heavy (cream).
           Omit t = fits every type.
     tc    types for one category only, overriding t there, e.g. { moist: CND } (rich balm: not a moisturiser for oily skin)
     sens  "ok" = suitable for sensitive skin (fragrance-free / made for sensitive skin)
           "no" = not for sensitive skin (acids, retinal, vitamin C, fragrance)
           omitted = unknown → hidden when the result shows sensitivity (we don't guess)
     teen  false = hidden for customers under 20 (retinal)
     sensOnly  1 = shown only when the result shows sensitivity (e.g. Toleriane)
     note  short Arabic line on why it fits (optional)
*/
(function (root) {
"use strict";

const ALL4 = ["oily", "combo", "dry", "normal"];
const OC = ["oily", "combo"], OCN = ["oily", "combo", "normal"], CND = ["combo", "normal", "dry"], ND = ["normal", "dry"];

const CATS = {
  cleanser: "غسول", moist: "مرطب", spf: "واقي شمس", serum: "سيروم ترطيب", acne: "للحبوب",
  soothe: "للتهدئة والبشرة الحساسة", pigment: "للتصبغات وتوحيد اللون", lines: "لعلامات التقدم في السن",
  pores: "للمسام",
  bodyWash: "غسول جسم", bodyLotion: "لوشن جسم", bodyCream: "كريم جسم غني", handCream: "لليدين",
  roughCare: "للأكواع والركب الخشنة", footCream: "للقدمين", bodySPF: "واقي شمس للجسم"
};

const FACE = [
  // O'Keevia — NMA own brand
  { own: 1, b: "O'Keevia أوكيفيا", n: "غسول منظف حب الشباب – 300 مل", c: ["cleanser"], t: OC, acneOnly: 1 },
  { own: 1, b: "O'Keevia أوكيفيا", n: "جل مائي مرطب بحمض الهيالورونيك – 50 مل", c: ["moist", "serum"], t: OCN, note: "قوام جل خفيف" },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم ترطيب البشرة الدهنية – 100 مل أو 200 مل", c: ["moist"], t: OC },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم الحلزون المرطب – 100 مل", c: ["moist"], t: CND },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم واقي شمسي SPF50 بمستخلص الجوجوبا والكركم – 50 مل", c: ["spf"] },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم حب الشباب – 50 مل", c: ["acne"] },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم سيبم بأحماض الفواكه للبشرة الدهنية والمعرضة لحب الشباب – 50 مل", c: ["acne"], t: OC, sens: "no" },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم التفتيح المطور – 100 مل", c: ["pigment"] },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم محيط العين – 20 مل", c: ["lines"], note: "لمنطقة حول العين" },

  // La Roche-Posay
  { b: "La Roche-Posay لاروش بوزيه", n: "Effaclar Foaming Gel Cleanser", c: ["cleanser"], t: OC, sens: "ok" },
  { b: "La Roche-Posay لاروش بوزيه", n: "Toleriane Moisturizer", c: ["moist"], sens: "ok", sensOnly: 1, note: "للبشرة الحساسة" },
  { b: "La Roche-Posay لاروش بوزيه", n: "Anthelios SPF50+", c: ["spf"], sens: "ok" },
  { b: "La Roche-Posay لاروش بوزيه", n: "Effaclar Duo(+)", c: ["acne"], t: OCN },
  { b: "La Roche-Posay لاروش بوزيه", n: "Hyalu B5 Serum", c: ["serum", "lines"], sens: "ok", note: "ترطيب ويخفف شكل الخطوط الرفيعة" },
  { b: "La Roche-Posay لاروش بوزيه", n: "CICAPLAST Baume B5+", c: ["moist", "soothe"], tc: { moist: CND }, sens: "ok", note: "يهدّي البشرة المتهيجة" },
  { b: "La Roche-Posay لاروش بوزيه", n: "Pure Vitamin C12 Serum", c: ["pigment", "lines"], sens: "no", note: "فيتامين C" },

  // Bioderma
  { b: "Bioderma بيوديرما", n: "Sébium Gel Moussant", c: ["cleanser"], t: OC },
  { b: "Bioderma بيوديرما", n: "Sensibio Gel Moussant", c: ["cleanser"], t: OCN, sens: "ok" },
  { b: "Bioderma بيوديرما", n: "Sensibio H2O", c: ["cleanser"], sens: "ok", note: "ماء ميسيلار يشيل المكياج والواقي" },
  { b: "Bioderma بيوديرما", n: "Sébium Hydra", c: ["moist"], t: OC, acneOnly: 1, note: "للبشرة اللي نشفتها منتجات الحبوب" },
  { b: "Bioderma بيوديرما", n: "Atoderm Crème Ultra", c: ["moist"], t: ["dry"], sens: "ok" },
  { b: "Bioderma بيوديرما", n: "Photoderm Ultra-fluid", c: ["spf"], t: OCN, sens: "ok", note: "قوام خفيف" },
  { b: "Bioderma بيوديرما", n: "Pigmentbio Daily Care SPF50+", c: ["pigment"], note: "مرطب يومي فيه واقي" },

  // Eucerin
  { b: "Eucerin يوسيرين", n: "Aquaporin Active", c: ["moist", "serum"], sens: "ok", note: "يرجّع الماء للبشرة" },
  { b: "Eucerin يوسيرين", n: "Hydro Protect SPF50+", c: ["spf"], t: CND },
  { b: "Eucerin يوسيرين", n: "DermoPurifyer Toner", c: ["acne", "pores"], t: OC },
  { b: "Eucerin يوسيرين", n: "Anti-Pigment Dual Serum", c: ["pigment"] },
  { b: "Eucerin يوسيرين", n: "Even Pigment Perfector Cleansing Foam", c: ["pigment"], note: "غسول يساعد مع التصبغات" },
  { b: "Eucerin يوسيرين", n: "Q10 Revitalizing Night Cream", c: ["lines"], note: "كريم ليلي" },
  { b: "Eucerin يوسيرين", n: "Anti-Age Sun Protection SPF50+", c: ["lines"], note: "واقي شمس يناسب علامات التقدم في السن" },

  // CeraVe
  { b: "CeraVe سيرافي", n: "Foaming Cleanser", c: ["cleanser"], t: OCN, sens: "ok" },
  { b: "CeraVe سيرافي", n: "Hydrating Cleanser", c: ["cleanser"], t: ND, sens: "ok" },
  { b: "CeraVe سيرافي", n: "SA Smoothing Cleanser", c: ["acne", "pores"], t: OCN, sens: "no", note: "فيه ساليسيليك أسيد" },
  { b: "CeraVe سيرافي", n: "Moisturizing Lotion", c: ["moist"], t: CND, sens: "ok" },
  { b: "CeraVe سيرافي", n: "Hydrating Hyaluronic Acid Serum", c: ["serum"], sens: "ok" },

  // Beauty of Joseon
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Green Plum Refreshing Cleanser", c: ["cleanser"], t: OCN },
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Dynasty Cream", c: ["moist"], t: ND },
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Relief Sun Rice + Probiotics SPF50+", c: ["spf"] },
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Ginseng Essence Water", c: ["serum", "lines"], t: CND },
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Glow Serum Propolis + Niacinamide", c: ["acne", "pores"], t: OCN, note: "نياسيناميد" },
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Glow Deep Serum Rice + Alpha-Arbutin", c: ["pigment"] },
  { b: "Beauty of Joseon بيوتي أوف جوسون", n: "Revive Eye Serum Ginseng + Retinal", c: ["lines"], sens: "no", teen: false, note: "فيه ريتنال: ما يُستخدم أثناء الحمل أو الرضاعة إلا باستشارة طبيب" },

  // Skin1004
  { b: "Skin1004 سكين 1004", n: "Madagascar Centella Ampoule Foam", c: ["cleanser"], t: OCN, sens: "ok" },
  { b: "Skin1004 سكين 1004", n: "Madagascar Centella Light Cleansing Oil", c: ["cleanser"], note: "خطوة أولى تشيل المكياج والواقي" },
  { b: "Skin1004 سكين 1004", n: "Madagascar Centella Soothing Cream", c: ["moist", "soothe"], t: OCN, sens: "ok" },
  { b: "Skin1004 سكين 1004", n: "Madagascar Centella Hyalu-Cica Water-Fit Sun Serum SPF50+", c: ["spf"], t: OCN, note: "قوام سيروم خفيف" },
  { b: "Skin1004 سكين 1004", n: "Madagascar Centella Ampoule", c: ["soothe"], sens: "ok" },
  { b: "Skin1004 سكين 1004", n: "Madagascar Centella Tone Brightening Capsule Ampoule", c: ["pigment"] },
  { b: "Skin1004 سكين 1004", n: "Poremizing Clay Stick Mask", c: ["pores"], t: OCN, note: "ماسك طين للمسام" }
];

const BODY = [
  // O'Keevia — NMA own brand
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم 5% يوريا للترطيب المكثف – 100 مل", c: ["bodyCream"] },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم يوريا 10% لترطيب البشرة الجافة – 100 مل", c: ["bodyCream", "roughCare"], t: ["heavy"] },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم يوريا لليدين 5% – 75 مل", c: ["handCream"] },
  { own: 1, b: "O'Keevia أوكيفيا", n: "كريم يوريا 10% للترطيب المكثف والتقشير اللطيف للقدمين – 75 مل", c: ["footCream"] },
  // The Old Tree — NMA own brand
  { own: 1, b: "The Old Tree ذا أولد تري", n: "صابونية ورق الغار الكريمية – 500 جم", c: ["bodyWash"], t: ["light"] },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "جل استحمام بالمسك والتوت الأسود", c: ["bodyWash"], t: ["light"], sens: "no" },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "لوشن الجسم باللوتس – 500 مل", c: ["bodyLotion"], t: ["light"] },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "زبادي الجسم – فانيلا", c: ["bodyLotion"], t: ["light"], sens: "no" },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "زبادي الجسم – كشمير", c: ["bodyLotion"], t: ["light"], sens: "no" },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "زبدة الجسم بزبدة الشيا النقية – 200 جم", c: ["bodyCream"], t: ["heavy"] },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "زيت اللوز الحلو للبشرة والشعر", c: ["bodyCream"], t: ["heavy"], note: "على الجلد وهو رطب بعد الشاور" },
  { own: 1, b: "The Old Tree ذا أولد تري", n: "كريم مرطب لتشققات القدم بخلاصة المرّة", c: ["footCream"] },

  // Eucerin
  { b: "Eucerin يوسيرين", n: "pH5 Shower Gel", c: ["bodyWash"], sens: "ok" },
  { b: "Eucerin يوسيرين", n: "UreaRepair PLUS 10% Urea Lotion", c: ["bodyCream", "roughCare", "footCream"], t: ["heavy"], sens: "ok" },
  { b: "Eucerin يوسيرين", n: "Roughness Relief Lotion", c: ["roughCare"] },
  { b: "Eucerin يوسيرين", n: "Advanced Repair Cream", c: ["bodyCream", "handCream"], t: ["heavy"], sens: "ok" },
  { b: "Eucerin يوسيرين", n: "Sun Protection SPF50+", c: ["bodySPF"] },

  // Bioderma
  { b: "Bioderma بيوديرما", n: "Atoderm Shower Gel", c: ["bodyWash"], sens: "ok" },
  { b: "Bioderma بيوديرما", n: "Atoderm Crème Ultra", c: ["bodyCream", "bodyLotion"], sens: "ok" },
  { b: "Bioderma بيوديرما", n: "Atoderm Intensive Baume", c: ["bodyCream"], t: ["heavy"], sens: "ok", note: "للجفاف الشديد" },

  // QV
  { b: "QV كيوفي", n: "QV Gentle Wash", c: ["bodyWash"], sens: "ok" },
  { b: "QV كيوفي", n: "QV Bath Oil", c: ["bodyWash"], t: ["heavy"], sens: "ok", note: "للجفاف القوي" },
  { b: "QV كيوفي", n: "QV Skin Lotion", c: ["bodyLotion"], sens: "ok" },
  { b: "QV كيوفي", n: "QV Cream", c: ["bodyCream", "handCream"], t: ["heavy"], sens: "ok" },

  // CeraVe (replaces Cetaphil, approved Dec 2026)
  { b: "CeraVe سيرافي", n: "Hydrating Cleanser", c: ["bodyWash"], sens: "ok" },
  { b: "CeraVe سيرافي", n: "Moisturizing Lotion", c: ["bodyLotion"], sens: "ok" },
  { b: "CeraVe سيرافي", n: "SA Smoothing Cleanser", c: ["roughCare"], sens: "no", note: "غسول فيه ساليسيليك أسيد للجلد الخشن" },

  // Vaseline
  { b: "Vaseline فازلين", n: "Intensive Care Advanced Repair Lotion", c: ["bodyLotion", "bodyCream"] },
  { b: "Vaseline فازلين", n: "Intensive Care Cocoa Radiant Lotion", c: ["bodyLotion"], t: ["light"], sens: "no" },
  { b: "Vaseline فازلين", n: "Healthy Bright Lotion", c: ["bodyLotion"], t: ["light"], sens: "no" },

  // Nivea
  { b: "Nivea نيفيا", n: "Smooth Daily Moisture Body Lotion", c: ["bodyLotion"], t: ["light"], sens: "no" },
  { b: "Nivea نيفيا", n: "Nourishing Body Milk", c: ["bodyLotion"], sens: "no" },
  { b: "Nivea نيفيا", n: "Essentially Enriched Body Lotion", c: ["bodyLotion", "bodyCream"], sens: "no" },
  { b: "Nivea نيفيا", n: "Repair & Care Body Lotion", c: ["bodyCream"], t: ["heavy"] },
  { b: "Nivea نيفيا", n: "Creme", c: ["bodyCream", "handCream"], t: ["heavy"], sens: "no" }
];

const MAX = 3, MAX_OWN = 2;

/* pick: up to MAX products for one category, NMA brands first (max MAX_OWN), then one per brand. */
function pick(list, cat, ctx, used) {
  const ok = list.filter(p => p.c.includes(cat) && !used.has(p)
    && (!(p.tc && p.tc[cat] || p.t) || ctx.types.every(t => (p.tc && p.tc[cat] || p.t).includes(t)))
    && (!ctx.sens || p.sens === "ok")
    && !(p.sens === "no" && ctx.sens)
    && !(p.teen === false && ctx.teen)
    && !(p.acneOnly && !ctx.acne)
    && !(p.sensOnly && !ctx.sens));
  const own = ok.filter(p => p.own).slice(0, MAX_OWN), out = [...own], brands = new Set();
  for (const p of ok) { if (out.length >= MAX) break; if (!p.own && !brands.has(p.b)) { out.push(p); brands.add(p.b); } }
  out.forEach(p => used.add(p));   // a product appears in one category only
  return out;
}

/* Face: res = assessFace / assessQuick result, pores = assessPores result (detailed form only). */
function faceSuggestions(res, pores) {
  if (!res || !res.complete || !res.type || res.type.key === "pending") return [];
  const t = res.type, s = res.scores;
  // uncertain → only products that fit every type; mixed → must fit both types
  const types = t.key === "uncertain" ? ALL4 : t.key === "mixed" ? [t.a, t.b] : [t.key];
  const sens = !!(res.sens.flag || (res.quick && res.sens.level === "single"));
  const ctx = { types, sens, teen: res.age === "teen", acne: s.acne >= 50 };
  const cats = ["cleanser", "moist", "spf"];
  if (ctx.acne) cats.push("acne");
  if (s.dehyd >= 50) cats.push("serum");
  if (sens) cats.push("soothe");
  if (s.pigment >= 50) cats.push("pigment");
  if (s.lines >= 50) cats.push("lines");
  if (pores && (pores.key === "moderate" || pores.key === "prominent")) cats.push("pores");
  const used = new Set();
  return cats.map(k => ({ k, name: CATS[k], items: pick(FACE, k, ctx, used) })).filter(g => g.items.length);
}

/* Body: mirrors bodyRecs in engine.js (same thresholds) so the suggestions match the care tips. */
function bodySuggestions(res) {
  if (!res || !res.complete || !res.recs) return [];
  const heavy = res.scores.dry >= 55 || res.type.key === "dry";
  const ctx = { types: [heavy ? "heavy" : "light"], sens: !!res.sens.flag, teen: false, acne: false };
  const cats = res.recs.categories.map(c => c.k).map(k => ({ bodyWash: "bodyWash", bodyLotion: "bodyLotion", bodyCream: "bodyCream", handCream: "handCream", roughCare: "roughCare", footCream: "footCream", bodySPF: "bodySPF" }[k])).filter(Boolean);
  // type filter applies to wash/lotion/cream only; regional products (hands, feet…) fit any body type
  // no de-duplication here: the same urea cream can rightly fit the whole body and the elbows/feet
  return cats.map(k => ({ k, name: CATS[k], items: pick(BODY, k, ["bodyWash", "bodyLotion", "bodyCream"].includes(k) ? ctx : { ...ctx, types: [] }, new Set()) })).filter(g => g.items.length);
}

const API = { FACE, BODY, CATS, faceSuggestions, bodySuggestions };
if (typeof module !== "undefined" && module.exports) module.exports = API; else root.NMA_PRODUCTS = API;
})(typeof window !== "undefined" ? window : globalThis);
