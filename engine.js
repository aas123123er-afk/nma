/* =====================================================================
   NMA Skin & Body Assessment Engine
   ---------------------------------------------------------------------
   طريقة تقديرية مبنية على أسئلة. ليست مثبتة طبياً ولا تشخّص أي مرض.

   HOW SCORING WORKS (transparent model)
   - Every question has relevance weights per dimension: q.w = {dim: weight}.
     The weight says how much this question tells us about that dimension.
   - Every answer has values 0..1 per dimension: o.v = {dim: value}.
     Missing value = 0 (the answer is evidence AGAINST that dimension).
   - o.only = [dims]  → this answer only speaks about these dims of q.w.
   - o.x = {dim:[value,weight]} → extra evidence outside q.w.
   - o.unknown = true → "ما أدري": counts for nothing, lowers confidence.
   - Dimension % = round(100 × Σ(weight × value) ÷ Σ(weight)), over the
     answered questions that speak about it. Dimensions are independent:
     they never need to add up to 100.
   - Regional evidence: o.r = [[regions], {dim:value}, weight, direct?]
     A region gets a % only with enough DIRECT evidence (MIN_REGION_W).
     Indirect evidence (e.g. "most of my body is dry") never creates a
     regional % on its own — it only adds a hint.
   - Sensitivity is never flagged from one isolated answer.
   - Dryness (lack of oil) and dehydration (lack of water) are separate.
   - Contradiction rules are listed explicitly per assessment.
   ===================================================================== */
(function (root) {
"use strict";

/* ---------- shared helpers ---------- */
const LEVEL = p => p == null ? null : p < 34 ? "low" : p < 67 ? "mid" : "high";
const LEVEL_AR = { low: "منخفض", mid: "متوسط", high: "عالي" };
const NEED_AR = { low: "عادية", mid: "متوسطة", high: "عالية" };
const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
const MIN_REGION_W = 1.5;      // face: about two questions about the region
const MIN_BODY_REGION_W = 0.6; // body: at least one direct answer about the region
const CONFLICT_W = 0.9;        // both opposite answers must carry at least this weight

function add(acc, key, dim, v, w, qid, direct) {
  const k = acc[key] || (acc[key] = {});
  const e = k[dim] || (k[dim] = { sw: 0, swv: 0, dw: 0, qs: new Set(), pts: [] });
  e.sw += w; e.swv += w * v; e.qs.add(qid);
  if (direct !== false) { e.dw += w; e.pts.push([v, w]); }
}
const pctOf = (e, minW = 0) => e && e.sw > 0 && e.sw >= minW ? Math.round(100 * e.swv / e.sw) : null;
const conflicted = e => !!e && e.pts.some(([v, w]) => v >= .9 && w >= CONFLICT_W) && e.pts.some(([v, w]) => v <= .1 && w >= CONFLICT_W);

/* Run a questionnaire: returns global (G) and regional (R) evidence. */
function collect(questions, answers) {
  const G = {}, R = {}; let unknown = 0, answered = 0;
  questions.forEach((q, i) => {
    const ai = answers[i];
    if (ai == null || ai < 0) return;
    answered++;
    const o = q.o[ai];
    if (o.unknown) { unknown++; return; }
    const dims = o.only || Object.keys(q.w);
    for (const d of dims) if (q.w[d]) add(G, "g", d, (o.v && o.v[d]) || 0, q.w[d], q.id);
    for (const d in (o.x || {})) add(G, "g", d, o.x[d][0], o.x[d][1], q.id);
    for (const [regs, vals, w, direct] of (o.r || []))
      for (const r of regs) for (const d in vals) add(R, r, d, vals[d], w, q.id, direct);
  });
  return { G: G.g || {}, R, unknown, answered };
}

/* =====================================================================
   FACE ASSESSMENT
   Dimensions: oil, dry, combo, normal, sens, acne, dehyd (dehydration)
   Regions: forehead, nose, chin, cheekR, cheekL (+ general face)
   ===================================================================== */
const ALL = ["forehead", "nose", "chin", "cheekR", "cheekL"];
const T2 = ["forehead", "nose"], TZ = ["forehead", "nose", "chin"], CH = ["cheekR", "cheekL"];

const FACE_Q_ALL = [
 { id: "f1", t: "بعد ما تغسل وجهك وتجففه، وش تحس؟",
   w: { oil: 1, dry: 1, combo: 1, normal: 1, dehyd: .5 },
   o: [
    { t: "وجهي مشدود وأحس إنه جاف.", v: { dry: 1, dehyd: .6 }, r: [[ALL, { dry: 1, oil: 0 }, 1]] },
    { t: "وجهي دهني ويلمع.", v: { oil: 1 }, r: [[ALL, { oil: 1, dry: 0 }, 1]] },
    { t: "أنفي وجبهتي دهنية، لكن خدودي جافة أو عادية.", v: { combo: 1, oil: .5, dry: .25 }, r: [[T2, { oil: 1, dry: 0 }, 1], [CH, { oil: 0, dry: .5 }, 1]] },
    { t: "وجهي مرتاح، لا هو دهني ولا جاف.", v: { normal: 1 }, r: [[ALL, { oil: 0, dry: 0 }, 1]] } ] },
 { id: "f2", t: "لما تصحى من النوم، كيف يكون وجهك؟",
   w: { oil: 1, dry: 1, combo: 1, normal: 1 },
   o: [
    { t: "جاف وأحياناً فيه قشور.", v: { dry: 1 }, r: [[ALL, { dry: 1, oil: 0 }, 1]] },
    { t: "دهني ويلمع.", v: { oil: 1 }, r: [[ALL, { oil: 1, dry: 0 }, 1]] },
    { t: "أنفي وجبهتي دهنية والباقي عادي.", v: { combo: 1, oil: .5 }, r: [[T2, { oil: 1, dry: 0 }, 1], [["chin", ...CH], { oil: 0, dry: 0 }, .8]] },
    { t: "طبيعي ومرتاح.", v: { normal: 1 }, r: [[ALL, { oil: 0, dry: 0 }, 1]] } ] },
 { id: "f3", t: "خلال اليوم، وش أكثر شيء تلاحظه على وجهك؟",
   w: { oil: 1, dry: .6, combo: 1, normal: 1, dehyd: 1 },
   o: [
    { t: "أحس وجهي ينشف ويشد.", v: { dry: 1, dehyd: 1 }, r: [[ALL, { dry: .4 }, .5]] },
    { t: "وجهي يصير دهني ويلمع.", v: { oil: 1 }, r: [[ALL, { oil: 1, dry: 0 }, 1]] },
    { t: "الدهون تظهر في أنفي وجبهتي أكثر.", v: { combo: 1, oil: .5 }, r: [[T2, { oil: 1, dry: 0 }, 1]] },
    { t: "ما ألاحظ شيء مزعج.", v: { normal: 1 }, r: [[ALL, { oil: 0, dry: 0 }, .7]] } ] },
 { id: "f4", t: "لما تحط مرطب على وجهك، كيف تحس؟",
   w: { oil: .8, dry: .6, combo: .8, normal: .8, dehyd: 1 },
   o: [
    { t: "وجهي يمتصه وأحس إني أحتاج ترطيب أكثر.", v: { dehyd: 1, dry: .7 }, r: [[ALL, { dry: .5 }, .5]] },
    { t: "وجهي يصير دهني وثقيل.", v: { oil: 1 }, r: [[ALL, { oil: 1 }, .6]] },
    { t: "بعض المناطق ترتاح وبعضها تصير دهنية.", v: { combo: 1 } },
    { t: "وجهي يصير ناعم ومرتاح.", v: { normal: 1 }, r: [[ALL, { oil: 0, dry: 0 }, .5]] } ] },
 // Rule: acne does NOT imply oily skin, so f5 never feeds "oil".
 // Its T-zone location answer (C) is a weak combination-pattern hint only.
 { id: "f5", t: "هل تطلع لك حبوب في وجهك؟",
   w: { acne: 1, combo: .4 },
   o: [
    { t: "نادراً.", v: {}, r: [[ALL, { acne: 0 }, 1]] },
    { t: "كثير وفي أماكن مختلفة.", v: { acne: 1 }, r: [[ALL, { acne: 1 }, 1]] },
    { t: "غالباً في الأنف والجبهة والذقن.", v: { acne: .7, combo: 1 }, r: [[TZ, { acne: 1 }, 1], [CH, { acne: 0 }, 1]] },
    { t: "أحياناً حبة أو حبتين.", v: { acne: .35 } } ] },
 { id: "f6", t: "كيف تكون خدودك مقارنة بأنفك وجبهتك؟",
   w: { combo: 1.2, oil: .6, dry: .6, normal: .5 },
   o: [
    { t: "خدودي جافة.", v: { dry: .8, combo: .3 }, only: ["combo", "dry"], r: [[CH, { dry: 1, oil: 0 }, 1.2]] },
    { t: "خدودي دهنية مثل باقي وجهي.", v: { oil: 1 }, only: ["combo", "oil"], r: [[ALL, { oil: 1, dry: 0 }, 1]] },
    { t: "خدودي عادية أو جافة وأنفي وجبهتي دهنية.", v: { combo: 1, oil: .5, dry: .3 }, only: ["combo", "oil", "dry"], r: [[T2, { oil: 1, dry: 0 }, 1], [CH, { oil: 0, dry: .5 }, 1]] },
    { t: "كل وجهي نفس الحالة تقريباً.", v: { normal: .5 }, only: ["combo", "normal"] } ] },
 // f7 + f9: wording revised at management's request (Dec 2026). Pimples alone after a new product are NOT a
 // sensitivity signal (may be purging or clogged pores), so that answer only adds a note.
 { id: "f7", t: "هل بعض الكريمات أو الغسولات أو المنتجات الجديدة تسبب لك حكة أو احمرار أو حبوب؟",
   w: { sens: 1 },
   o: [ { t: "نعم، حكة أو احمرار بشكل متكرر.", v: { sens: 1 } }, { t: "لا، نادراً.", v: {} }, { t: "أحياناً حكة أو احمرار، حسب المنتج.", v: { sens: .5 } }, { t: "حبوب بس، بدون حكة أو احمرار.", v: {}, only: [], note: "purge" }, { t: "ما أدري.", unknown: true } ] },
 { id: "f8", t: "لما تطلع في الشمس والحر، وش يصير لوجهك؟",
   w: { oil: .8, dry: .4, combo: .8, normal: .6, dehyd: .8 },
   o: [
    { t: "أحس وجهي ينشف ويشد.", v: { dehyd: 1, dry: .4 }, r: [[ALL, { dry: .5 }, .5]] },
    { t: "يصير دهني ويلمع كثير.", v: { oil: 1 }, r: [[ALL, { oil: 1, dry: 0 }, .8]] },
    { t: "أنفي وجبهتي يصيرون دهنيين أكثر.", v: { combo: 1, oil: .5 }, r: [[T2, { oil: 1, dry: 0 }, .8]] },
    { t: "ما يتغير كثير.", v: { normal: .7 }, r: [[ALL, { oil: 0, dry: 0 }, .4]] } ] },
 { id: "f9", t: "هل تعاني من احمرار أو تحسس متكرر بسبب الحرارة أو العطور أو الأطعمة الحارة؟",
   w: { sens: 1 },
   o: [ { t: "نعم، من أكثر من سبب.", v: { sens: 1 } }, { t: "لا، نادراً.", v: {} }, { t: "نعم، من سبب واحد بس.", v: { sens: .5 }, note: "trigger" }, { t: "تطلع لي حبوب صغيرة مع الشمس أو الحر.", v: { sens: .5 }, note: "heat" }, { t: "ما أعرف.", unknown: true } ] },

 /* Added at management's request (Dec 2026). None of these feeds the skin type. */
 // Age: context for notes and care tips only, never scored.
 { id: "c1", t: "كم عمرك؟", w: {},
   o: [ { t: "أقل من 20 سنة.", age: "teen" }, { t: "من 20 إلى 29 سنة.", age: "20s" }, { t: "من 30 إلى 39 سنة.", age: "30s" }, { t: "40 سنة أو أكثر.", age: "40s" } ] },
 // Small clustered pimples = one sensitivity signal. Large ones = not sensitivity; they never feed "oil" (acne ≠ oily).
 { id: "s2", t: "إذا طلعت لك حبوب، كيف تكون في العادة؟",
   w: { sens: .5 },
   o: [ { t: "كبيرة ومتفرقة وداخلها دهون.", v: {}, note: "bigAcne" }, { t: "صغيرة ومتقاربة، وأحياناً معها احمرار.", v: { sens: .6 }, note: "smallAcne" }, { t: "خليط من الاثنين.", v: { sens: .3 } }, { t: "ما تطلع لي حبوب غالباً.", only: [] }, { t: "ما أدري.", unknown: true } ] },
 // "No diagnosis" is not evidence against sensitivity, so it counts for nothing.
 { id: "s1", t: "هل سبق تشخيصك بإكزيما أو وردية أو حساسية تلامسية؟",
   w: { sens: 1 },
   o: [ { t: "نعم، شخّصني طبيب.", v: { sens: 1 }, note: "diagnosed" }, { t: "لا.", only: [] }, { t: "عندي أعراض مشابهة، لكن ما تشخّصت.", v: { sens: .5 }, note: "symptoms" } ] },
 { id: "l1", t: "هل تظهر لديك خطوط في الوجه أثناء الراحة؟", h: "يعني ووجهك مرتاح، بدون ابتسامة أو رفع حواجب. اختر إجابة وحدة.",
   w: { lines: 1 },
   o: [ { t: "نعم، واضحة.", v: { lines: 1 } }, { t: "خطوط خفيفة أشوفها عن قرب.", v: { lines: .5 } }, { t: "لا، تظهر بس مع تعابير الوجه أو ما تظهر.", v: {} }, { t: "ما انتبهت.", unknown: true } ] },
 { id: "g1", t: "هل لديك كلف أو نمش أو بقع داكنة أو لون بشرة غير موحد؟",
   w: { pigment: 1 },
   o: [ { t: "نعم، واضحة.", v: { pigment: 1 } }, { t: "خفيفة أو في أماكن قليلة.", v: { pigment: .5 } }, { t: "لا.", v: {} }, { t: "ما انتبهت.", unknown: true } ] }
];

/* v2 short form (Dec 2026): 7 of the 9 original face questions + 5 added in v3 (c1 s2 l1 g1 s1).
   Dropped as redundant: f2 (on waking ≈ f1) and f4 (moisturiser).
   Chosen by simulation against the full form: see README §3a. */
const FACE_IDS = ["f1", "f3", "f6", "f8", "f5", "f7", "f9", "c1", "s2", "l1", "g1", "s1"];
const FACE_Q = FACE_IDS.map(id => FACE_Q_ALL.find(q => q.id === id));
const fa = (a, id) => a[FACE_IDS.indexOf(id)];

const FACE_REGIONS = [
 { k: "forehead", ar: "الجبهة" }, { k: "nose", ar: "الأنف" }, { k: "chin", ar: "الذقن" },
 { k: "cheekL", ar: "الخد الأيسر" }, { k: "cheekR", ar: "الخد الأيمن" }
];
const FACE_TYPES = {
 oily:   { ar: "بشرة دهنية", en: "Oily Skin", x: "وجهك يطلّع دهون أكثر من حاجته، فيلمع وتبان المسام والحبوب أسهل." },
 dry:    { ar: "بشرة جافة", en: "Dry Skin", x: "وجهك يطلّع دهون قليلة، فيحس بشد وممكن يتقشر. يحتاج ترطيب يحمي طبقته الخارجية." },
 combo:  { ar: "بشرة مختلطة", en: "Combination Skin", x: "الأنف والجبهة أدهن، والخدود عادية أو جافة. كل منطقة تحتاج عناية مختلفة شوي." },
 normal: { ar: "بشرة عادية", en: "Normal Skin", x: "وجهك متوازن، لا دهون زايدة ولا جفاف واضح. الهدف إنك تحافظ عليه." }
};

/* Face contradiction rules (explicit and documented) */
const FACE_CONTRA = [
 // (v1 FC1 compared f1 with f2; f2 is not asked in the short form.)
 { id: "FC2", test: a => fa(a, "f6") === 3 && ["f1", "f3", "f8"].filter(id => fa(a, id) === 2).length >= 2,
   ar: "قلت إن وجهك كله نفس الحالة، بس في أسئلة ثانية قلت إن الأنف والجبهة أدهن من الباقي." },
 { id: "FC3", test: a => fa(a, "f6") === 1 && fa(a, "f1") === 2,
   ar: "قلت إن خدودك دهنية مثل باقي وجهك، وقبلها قلت إن الدهون في الأنف والجبهة بس." },
 { id: "FC4", test: a => fa(a, "f6") === 0 && fa(a, "f1") === 1,
   ar: "قلت إن خدودك جافة، وقبلها قلت إن وجهك كله دهني." }
];

function sensFrom(G, kind, diagnosed) {
  // Count independent signals; never flag from one isolated answer.
  // Only exception: a doctor's diagnosis (s1), which is not a guess from symptoms.
  const e = G.sens;
  if (!e) return { level: "unknown", flag: false, pct: null, n: 0, ar: "نحتاج معلومات أكثر", text: "ما جاوبت على أسئلة الحساسية بإجابة واضحة." };
  const n = e.qs.size, pct = pctOf(e), strong = e.pts.filter(([v]) => v >= 1).length, some = e.pts.filter(([v]) => v >= .4).length;
  if (diagnosed) return { level: "clear", flag: true, pct, n, ar: "مؤشرات واضحة", text: "قلت إن طبيب شخّصك بحالة جلدية من قبل، فتعامل مع بشرتك كبشرة حساسة." };
  const need = kind === "body" ? 3 : 2;
  if (some === 0) return { level: "none", flag: false, pct, n, ar: "ما فيه مؤشرات", text: "إجاباتك ما فيها علامات تحسس." };
  // Four face questions speak about sensitivity: two faint signals against clear "no" answers are not enough.
  if (kind === "face" && some >= 2 && pct < 40) return { level: "faint", flag: false, pct, n, ar: "إشارات خفيفة", text: "فيه إشارات خفيفة، بس باقي إجاباتك ما تدل على بشرة حساسة." };
  if (some >= need && strong >= 1) return { level: "clear", flag: true, pct, n, ar: "مؤشرات واضحة", text: "أكثر من إجابة تقول إن بشرتك تتأثر بسهولة." };
  if (some >= 2) return { level: "possible", flag: true, pct, n, ar: "مؤشرات محتملة", text: "فيه أكثر من علامة خفيفة إن بشرتك ممكن تتحسس." };
  return { level: "single", flag: false, pct, n, ar: "إشارة وحدة بس", text: "فيه إجابة وحدة بس تدل على تحسس، وهذا ما يكفي عشان نقول إن بشرتك حساسة." };
}

function confidenceOf(start, reasons, contradictions) {
  // Never above 95 (this is an estimate); never above 70 when answers contradict each other.
  const pct = clamp(Math.round(start), 10, contradictions ? 70 : 95);
  return { pct, level: pct >= 75 ? "high" : pct >= 50 ? "mid" : "low", ar: pct >= 75 ? "عالية" : pct >= 50 ? "متوسطة" : "منخفضة", reasons };
}

/* Quick form: 5 questions (management's choice, Dec 2026). p6 describes the T-zone surface, so here (and only here)
   it is read as oil/dry evidence. An oily T-zone fits both oily and combination skin; f1 decides between them. */
const TZ_OILY = { v: { oil: .6, combo: 1 } };
const QUICK_TZ = { id: "p6", w: { oil: 1, dry: 1, combo: 1, normal: 1 }, o: [TZ_OILY, TZ_OILY, { v: { normal: 1 } }, { v: { dry: 1 } }] };
const QUICK_FLOW = ["c1", "f1", "p6", "f5", "f9"];
const QUICK_CONTRA = [
 { id: "QC1", test: (a, p) => pa(p, "p6") === 3 && (fa(a, "f1") === 1 || fa(a, "f1") === 2),
   ar: "قلت إن وجهك أو أنفك وجبهتك دهنية بعد الغسيل، وبعدها قلت إن نفس المنطقة جافة أو مشدودة." }
];
const QUICK_MAX_CONF = 70;   // a clear quick result starts here, then loses points like the detailed form

/* Short explanations triggered by specific answers (o.note). They never change a score. */
const FACE_NOTES = {
 purge: "قلت إن المنتجات الجديدة تطلع لك حبوب بدون حكة أو احمرار، وهذا لحاله ما نحسبه حساسية. ممكن تكون حبوب تطهير (Purging) إذا المنتج فيه مادة فعّالة مثل الريتنول أو الأحماض، وممكن يكون المنتج يسد المسام. إذا طوّلت أكثر من 6 أسابيع تقريباً أو زادت، وقّف المنتج.",
 trigger: "التحسس عندك من سبب واحد بس، فممكن بشرتك مو حساسة بشكل عام. حاول تتجنب السبب نفسه.",
 heat: "الحبوب الصغيرة مع الشمس أو الحر ممكن تكون بسبب الحرارة والعرق، مو بسبب المنتج اللي تستخدمه.",
 bigAcne: "وصفت حبوبك بأنها كبيرة ومتفرقة وداخلها دهون. هذا الشكل ما يدل على حساسية.",
 smallAcne: "الحبوب الصغيرة المتقاربة مع احمرار ممكن تكون علامة تحسس، فحسبناها إشارة وحدة مع باقي إجاباتك.",
 diagnosed: "بما إن عندك تشخيص سابق، اسأل طبيبك قبل أي منتج فيه مادة فعّالة مثل الريتنول أو الأحماض.",
 symptoms: "إذا الأعراض تتكرر عليك، الأفضل تراجع طبيب جلدية عشان يتأكد منها."
};
const AGE_NOTES = {
 teen: "في سن المراهقة تزيد الدهون والحبوب غالباً، وهذا شي شائع.",
 "20s": "في هذا العمر تنتشر كل أنواع البشرة، فالنتيجة تعتمد على إجاباتك.",
 "30s": "في هذا العمر تنتشر كل أنواع البشرة، فالنتيجة تعتمد على إجاباتك. واقي الشمس يومياً يأخر ظهور الخطوط والتصبغات.",
 "40s": "بعد الأربعين تميل البشرة غالباً للجفاف وتبان علامات التقدم بالعمر، وهذا طبيعي. الترطيب يصير أهم."
};

const assessFace = answers => analyseFace(FACE_Q, answers || [], answers || [], FACE_CONTRA, false);
/* a, p = the same sparse arrays the detailed form uses (indexed by FACE_IDS / PORE_IDS) */
function assessQuick(a, p) {
  a = a || []; p = p || [];
  const qs = QUICK_FLOW.map(id => id === "p6" ? QUICK_TZ : FACE_Q[FACE_IDS.indexOf(id)]);
  return analyseFace(qs, QUICK_FLOW.map(id => id === "p6" ? pa(p, id) : fa(a, id)), a, QUICK_CONTRA, true, p);
}

/* qs + ans: questions and their answers in step; a: answers indexed by FACE_IDS, for the rules */
function analyseFace(qs, ans, a, rules, quick, p) {
  const { G, R, unknown, answered } = collect(qs, ans);
  const complete = qs.every((_, i) => ans[i] != null);
  const picked = qs.map((q, i) => ans[i] == null ? null : q.o[ans[i]]).filter(Boolean);
  const noteKeys = picked.map(o => o.note).filter(Boolean);
  const age = (picked.find(o => o.age) || {}).age || null;
  const P = d => pctOf(G[d]);
  const s = { oil: P("oil"), dry: P("dry"), combo: P("combo"), normal: P("normal"), dehyd: pctOf(G.dehyd, 1.5), acne: P("acne"), sens: P("sens"), lines: P("lines"), pigment: P("pigment") };
  s.hyd = s.dry == null && s.dehyd == null ? null : Math.max(s.dry || 0, s.dehyd || 0);
  const ev = {}; for (const d in G) ev[d] = G[d].qs.size;

  const contra = complete ? rules.filter(c => c.test(a, p)).map(c => ({ id: c.id, ar: c.ar })) : [];
  const sens = sensFrom(G, "face", noteKeys.includes("diagnosed"));
  if (quick && sens.level === "single") { sens.ar = "محتملة، تحتاج تأكيد"; sens.text = "فيه إشارة تحسس من سؤال واحد، وهذا ما يكفي للتأكيد. التحليل التفصيلي يسأل عنها أكثر."; }

  // main type
  const cands = ["oily", "dry", "combo", "normal"].map(k => [k, s[{ oily: "oil", dry: "dry", combo: "combo", normal: "normal" }[k]] || 0]).sort((x, y) => y[1] - x[1]);
  const [[k1, v1], [k2, v2]] = cands;
  let type, reasons = [], conf = 100;
  if (unknown) { conf -= 8 * unknown; reasons.push(`${unknown === 1 ? "سؤال واحد جاوبت عليه" : unknown === 2 ? "سؤالين جاوبت عليهم" : unknown + " أسئلة جاوبت عليها"} بـ(ما أدري)`); }
  if (contra.length) { conf -= 25 * contra.length; reasons.push("فيه إجابات متعارضة"); }
  const conflictedRegions = ALL.filter(k => R[k] && (conflicted(R[k].oil) || conflicted(R[k].dry))).length;
  if (!complete) type = { key: "pending" };
  else if (contra.length >= (quick ? 1 : 2) || v1 < 40 || (contra.length >= 1 && (v1 - v2 < 10 || conflictedRegions >= 3))) {
    type = { key: "uncertain", ar: "نتيجة غير مؤكدة", en: "Uncertain Result", x: "إجاباتك ما تعطي صورة واضحة، فما نبي نعطيك نتيجة غلط. جاوب مرة ثانية على أساس حالتك المعتادة." };
    conf -= 15;
  } else if (v1 - v2 < 10) {
    type = { key: "mixed", a: k1, b: k2, ar: `بين ${FACE_TYPES[k1].ar} و${FACE_TYPES[k2].ar}`, en: `${FACE_TYPES[k1].en} / ${FACE_TYPES[k2].en}`, x: "إجاباتك قريبة بين نوعين، فبشرتك فيها صفات من الاثنين." };
    conf -= 15; reasons.push("نوعين قريبين من بعض");
  } else type = { key: k1, ...FACE_TYPES[k1] };
  if (complete && v1 < 50 && type.key !== "uncertain") { conf -= 10; reasons.push("ما فيه نوع واضح بقوة"); }
  if (sens.level === "single") reasons.push("إشارة الحساسية جات من إجابة وحدة");

  if (quick) reasons.push("التحليل السريع أسئلته أقل، فثقته ما تتعدى 70%");

  // regions
  const regions = FACE_REGIONS.map(({ k, ar }) => {
    const e = R[k] || {};
    const oil = pctOf(e.oil, MIN_REGION_W), dry = pctOf(e.dry, MIN_REGION_W);
    const acne = pctOf(e.acne, 1);
    const ok = oil != null || dry != null;
    const conflict = conflicted(e.oil) || conflicted(e.dry);
    const hyd = dry == null ? null : Math.max(dry, s.dehyd || 0);
    return { k, ar, ok, conflict, oil, dry, acne, hyd };
  });
  regions.push({ k: "general", ar: "الوجه بشكل عام", ok: complete, general: true, oil: s.oil, dry: s.dry, acne: s.acne, hyd: s.hyd, sens });

  const concerns = [];
  if (complete && type.key === "uncertain") concerns.push("ما نقدر نحدد المشاكل بثقة لأن الإجابات متعارضة");
  else if (complete) {
    if (s.oil >= 60) concerns.push("دهون ولمعان زايد");
    if (s.dry >= 55) concerns.push("جفاف (نقص دهون)");
    if (s.dehyd >= 50) concerns.push(s.oil >= 50 ? "نقص ماء مع إن بشرتك دهنية" : "نقص ماء في البشرة");
    if (s.acne >= 50) concerns.push("قابلية لظهور الحبوب");
    if (s.pigment >= 50) concerns.push(s.pigment >= 67 ? "تصبغات واضحة" : "تصبغات خفيفة");
    if (s.lines >= 50) concerns.push(s.lines >= 67 ? "خطوط واضحة أثناء الراحة" : "خطوط رفيعة أثناء الراحة");
    if (sens.flag) concerns.push("مؤشرات حساسية");
    if (!concerns.length) concerns.push("ما فيه مشكلة واضحة، حافظ على روتين بسيط");
  }
  const r = { kind: "face", quick, age, ageNote: AGE_NOTES[age] || "", notes: noteKeys.map(k => FACE_NOTES[k]), complete, answered, total: qs.length, scores: s, evidence: ev, type, sens, regions, contradictions: contra, concerns, confidence: confidenceOf(quick ? conf - (100 - QUICK_MAX_CONF) : conf, reasons, contra.length) };
  r.recs = complete ? faceRecs(r) : null;
  return r;
}

/* =====================================================================
   BODY ASSESSMENT
   Dimensions: dry (overall dryness), hyd (hydration need), rough, sens,
               regDry (regional dryness), regDiff (regional differences), sun, normal
   Regions: hands, arms, elbows, legs, knees, feet, general
   ===================================================================== */
const LIMBS = ["hands", "arms", "elbows", "legs", "knees", "feet"];
const GEN = ["general"];
const BODY_Q = [
 { id: "b1", t: "بعد الاستحمام وتجفيف جسمك، كيف تحس بجلدك؟",
   w: { dry: 1, hyd: .8, regDiff: .8, sens: .5, normal: 1 },
   o: [
    { t: "أحس جلدي مشدود وجاف.", v: { dry: 1, hyd: 1 }, r: [[GEN, { dry: 1 }, 1]] },
    { t: "أحس جلدي ناعم ومرتاح.", v: { normal: 1 }, r: [[GEN, { dry: 0, sens: 0 }, 1]] },
    { t: "بعض المناطق جافة وبعضها طبيعية.", v: { regDiff: 1, dry: .4, hyd: .5 }, x: { regDry: [.7, .8] } },
    { t: "أحس بحكة أو تهيّج.", v: { sens: 1 }, only: ["sens"], r: [[GEN, { sens: 1 }, 1]] } ] },
 { id: "b2", t: "هل تلاحظ جفاف أو قشور في جسمك؟",
   w: { dry: 1, hyd: .6 },
   o: [
    { t: "نعم، في أغلب جسمي.", v: { dry: 1, hyd: .8 }, r: [[GEN, { dry: 1 }, 1], [LIMBS, { dry: 1 }, .4, false]] },
    { t: "نعم، لكن في أماكن معينة.", v: { dry: .3, hyd: .4 }, x: { regDry: [1, 1], regDiff: [.8, .8] } },
    { t: "أحياناً وبشكل خفيف.", v: { dry: .4, hyd: .3 }, r: [[GEN, { dry: .4 }, 1]] },
    { t: "لا، ما ألاحظ جفاف.", v: {}, x: { regDry: [0, .6] }, r: [[GEN, { dry: 0 }, 1], [LIMBS, { dry: 0 }, .4, false]] } ] },
 { id: "b3", t: "كيف تكون بشرة يديك غالباً؟",
   w: { dry: .5, rough: .5, hyd: .4, sens: .4 },
   o: [
    { t: "جافة وخشنة.", v: { dry: 1, rough: 1, hyd: 1 }, r: [[["hands"], { dry: 1, rough: .8 }, 1]] },
    { t: "طبيعية وناعمة.", v: {}, r: [[["hands"], { dry: 0, rough: 0, sens: 0 }, 1]] },
    { t: "تجف أحياناً، خصوصاً بعد الغسيل.", v: { dry: .6, hyd: .8 }, r: [[["hands"], { dry: .6, rough: .2 }, 1]] },
    { t: "تحكني أو تحمر بسهولة.", v: { sens: 1 }, only: ["sens"], r: [[["hands"], { sens: 1 }, 1]] } ] },
 { id: "b4", t: "كيف تكون بشرة رجليك (الساقين)؟",
   w: { dry: .5, hyd: .4, sens: .4 },
   o: [
    { t: "جافة وأحياناً فيها قشور.", v: { dry: 1, hyd: 1 }, r: [[["legs"], { dry: 1, rough: .4 }, 1]] },
    { t: "ناعمة وطبيعية.", v: {}, r: [[["legs"], { dry: 0, rough: 0, sens: 0 }, 1]] },
    { t: "جافة من بعض الأماكن فقط.", v: { dry: .5 }, x: { regDiff: [.6, .6], regDry: [.7, .6] }, r: [[["legs"], { dry: .5 }, 1]] },
    { t: "فيها حكة أو تهيّج أحياناً.", v: { sens: 1 }, only: ["sens"], r: [[["legs"], { sens: 1 }, 1]] } ] },
 { id: "b5", t: "كيف تكون الأكواع والركب عندك؟",
   w: { rough: 1, dry: .4 },
   o: [
    { t: "خشنة وجافة.", v: { rough: 1, dry: 1 }, r: [[["elbows", "knees"], { dry: 1, rough: 1 }, 1]] },
    { t: "طبيعية وناعمة.", v: {}, r: [[["elbows", "knees"], { dry: 0, rough: 0 }, 1]] },
    { t: "فيها جفاف أو خشونة بسيطة.", v: { rough: .5, dry: .5 }, r: [[["elbows", "knees"], { dry: .5, rough: .5 }, 1]] },
    { t: "ما انتبهت لها.", unknown: true } ] },
 { id: "b6", t: "هل الصابون أو الشاور جل يسبب لك جفاف أو حكة؟",
   w: { sens: .8, dry: .4 },
   o: [
    { t: "نعم، غالباً.", v: { sens: .7, dry: .6 }, r: [[GEN, { sens: .6 }, .8]] },
    { t: "لا، ما يسبب لي شيء.", v: {}, r: [[GEN, { sens: 0 }, .8]] },
    { t: "أحياناً حسب المنتج.", v: { sens: .4 }, only: ["sens"], r: [[GEN, { sens: .4 }, .8]] },
    { t: "ما أعرف.", unknown: true } ] },
 { id: "b7", t: "لما تستخدم لوشن الجسم، وش تلاحظ؟",
   w: { hyd: 1, dry: .6, sens: .4 },
   o: [
    { t: "ترتاح بشرتي، لكن يرجع الجفاف بسرعة.", v: { hyd: 1, dry: .6 }, r: [[GEN, { dry: .6 }, .6]] },
    { t: "تبقى بشرتي ناعمة ومرطبة.", v: {}, r: [[GEN, { dry: 0 }, .6]] },
    { t: "بعض المناطق تتحسن وبعضها تبقى جافة.", v: { hyd: .5 }, x: { regDiff: [1, 1], regDry: [.8, .8] } },
    { t: "أحياناً يسبب لي حكة أو احمرار.", v: { sens: 1 }, only: ["sens"], r: [[GEN, { sens: 1 }, .8]] } ] },
 { id: "b8", t: "هل تحس أن بعض مناطق جسمك تحتاج ترطيب أكثر من غيرها؟",
   w: { dry: 1, hyd: 1 },
   o: [
    { t: "نعم، أغلب جسمي يحتاج ترطيب.", v: { dry: 1, hyd: 1 }, r: [[GEN, { dry: 1 }, .8], [LIMBS, { dry: 1 }, .4, false]] },
    { t: "لا، جسمي بشكل عام مرتاح.", v: {}, x: { regDry: [0, .6] }, r: [[GEN, { dry: 0 }, .8], [LIMBS, { dry: 0 }, .4, false]] },
    { t: "نعم، مثل اليدين والرجلين والأكواع.", v: { dry: .4, hyd: .6 }, x: { regDry: [1, 1], regDiff: [1, 1] }, r: [[["hands", "legs", "elbows"], { dry: .8 }, .6]] },
    { t: "بعض المناطق تتحسس من المنتجات.", v: {}, only: [], x: { sens: [.8, .8] } } ] },
 { id: "b9", t: "هل تتعرض بشرة جسمك للشمس بشكل متكرر؟",
   w: { sun: 1 },
   o: [ { t: "نعم، بشكل يومي.", v: { sun: 1 } }, { t: "أحياناً.", v: { sun: .5 } }, { t: "نادراً.", v: { sun: .2 } }, { t: "لا، غالباً أكون بعيداً عن الشمس.", v: {} } ] }
];
/* Optional regional questions: improve arms & feet, which the main questions don't cover */
const BODY_OPT = [
 { id: "o1", t: "كيف تكون بشرة ذراعينك؟", w: { sens: .4 },
   o: [
    { t: "جافة أو فيها قشور.", v: {}, only: [], r: [[["arms"], { dry: 1, rough: .3 }, 1]] },
    { t: "ناعمة وطبيعية.", v: {}, only: [], r: [[["arms"], { dry: 0, rough: 0, sens: 0 }, 1]] },
    { t: "تحكني أو تحمر أحياناً.", v: { sens: 1 }, r: [[["arms"], { sens: 1 }, 1]] },
    { t: "ما انتبهت لها.", unknown: true } ] },
 { id: "o2", t: "كيف تكون قدميك وكعوبك؟", w: { rough: .5 },
   o: [
    { t: "الكعب خشن أو متشقق.", v: { rough: 1 }, r: [[["feet"], { dry: 1, rough: 1 }, 1]] },
    { t: "ناعمة وطبيعية.", v: {}, r: [[["feet"], { dry: 0, rough: 0 }, 1]] },
    { t: "جافة شوي.", v: { rough: .3 }, r: [[["feet"], { dry: .6, rough: .3 }, 1]] },
    { t: "ما انتبهت لها.", unknown: true } ] }
];
const BODY_REGIONS = [
 { k: "hands", ar: "اليدين" }, { k: "arms", ar: "الذراعين" }, { k: "elbows", ar: "الأكواع" },
 { k: "legs", ar: "الساقين" }, { k: "knees", ar: "الركب" }, { k: "feet", ar: "القدمين" }, { k: "general", ar: "الجسم بشكل عام" }
];
const BODY_CONTRA = [
 { id: "BC1", test: a => a[1] === 3 && (a[0] === 0 || a[7] === 0), ar: "قلت إنك ما تلاحظ جفاف، وفي سؤال ثاني قلت إن جلدك جاف أو أغلب جسمك يحتاج ترطيب." },
 { id: "BC2", test: a => a[1] === 0 && (a[7] === 1 || a[0] === 1), ar: "قلت إن أغلب جسمك جاف، وفي سؤال ثاني قلت إن جسمك مرتاح وناعم." },
 { id: "BC3", test: a => a[1] === 0 && a[2] === 1 && a[3] === 1, ar: "قلت إن أغلب جسمك جاف، بس يدينك ورجليك طبيعية." }
];

function assessBody(answers, optAnswers) {
  const a = answers || [], oa = optAnswers || [];
  const all = BODY_Q.concat(BODY_OPT), allA = BODY_Q.map((_, i) => a[i]).concat(BODY_OPT.map((_, i) => oa[i]));
  const { G, R, unknown } = collect(all, allA);
  const complete = BODY_Q.every((_, i) => a[i] != null);
  const s = { dry: pctOf(G.dry), hyd: pctOf(G.hyd), rough: pctOf(G.rough), sens: pctOf(G.sens), regDry: pctOf(G.regDry), regDiff: pctOf(G.regDiff), sun: pctOf(G.sun) };
  const ev = {}; for (const d in G) ev[d] = G[d].qs.size;
  const sens = sensFrom(G, "body");
  const contra = complete ? BODY_CONTRA.filter(c => c.test(a)).map(c => ({ id: c.id, ar: c.ar })) : [];

  const regions = BODY_REGIONS.map(({ k, ar }) => {
    const e = R[k] || {};
    const direct = Math.max(...["dry", "rough", "sens"].map(d => (e[d] && e[d].dw) || 0));
    const ok = direct >= MIN_BODY_REGION_W;
    const dpct = (d) => { const x = e[d]; if (!x || x.dw <= 0) return null; let sw = 0, swv = 0; x.pts.forEach(([v, w]) => { sw += w; swv += w * v; }); return Math.round(100 * swv / sw); };
    const dry = ok ? dpct("dry") : null, rough = ok ? dpct("rough") : null, sensR = ok ? dpct("sens") : null;
    const conflict = conflicted(e.dry);
    // indirect hint (never a percentage)
    let hint = null;
    if (!ok && e.dry && e.dry.sw > 0) hint = e.dry.swv / e.dry.sw >= .6 ? "جسمك بشكل عام جاف، فغالباً هذي المنطقة تحتاج ترطيب، لكن ما عندنا إجابة خاصة فيها." : "جسمك بشكل عام مرتاح، لكن ما عندنا إجابة خاصة عن هذي المنطقة.";
    const hydBase = k === "general" ? Math.max(dry || 0, s.hyd || 0) : dry;
    return { k, ar, ok, dry, rough, sens: sensR, sensN: e.sens ? e.sens.qs.size : 0, hyd: hydBase, conflict, hint };
  });

  let conf = 100; const reasons = [];
  if (unknown) { conf -= 8 * unknown; reasons.push(`فيه ${unknown} إجابة (ما أدري/ما انتبهت)`); }
  if (contra.length) { conf -= 25 * contra.length; reasons.push("فيه إجابات متعارضة"); }
  const missing = regions.filter(r => !r.ok).map(r => r.ar);
  if (missing.length) { conf -= 4 * missing.length; reasons.push(`ما عندنا معلومات كافية عن: ${missing.join("، ")}`); }

  const known = regions.filter(r => r.ok && r.k !== "general" && r.dry != null);
  const dryRegions = known.filter(r => r.dry >= 60), okRegions = known.filter(r => r.dry <= 30);
  let type;
  if (!complete) type = { key: "pending" };
  else if (contra.length >= 2 || (contra.length >= 1 && regions.find(r => r.k === "general").conflict)) type = { key: "uncertain", ar: "نتيجة غير مؤكدة", en: "Uncertain Result", x: "إجاباتك عن جسمك متعارضة، فما نبي نعطيك نتيجة غلط. جاوب على أساس حالتك المعتادة." };
  else if (s.dry >= 60 && !(okRegions.length >= 2)) type = { key: "dry", ar: "جفاف عام في الجسم", en: "Generally Dry Skin", x: "أغلب جسمك يجف بسهولة ويحتاج ترطيب يومي." };
  else if ((s.regDry >= 50 || s.regDiff >= 50 || (dryRegions.length && okRegions.length)) && (dryRegions.length || s.regDry >= 50))
    type = { key: "regional", ar: "جفاف في مناطق معينة", en: "Regional Dryness", x: dryRegions.length ? `فيه مناطق أنشف من غيرها، خصوصاً: ${dryRegions.map(r => r.ar).join("، ")}.` : "فيه مناطق في جسمك أنشف من غيرها." };
  else if (sens.flag && (s.dry || 0) < 50) type = { key: "sensitive", ar: "مؤشرات بشرة حساسة", en: "Sensitive Skin Indicators", x: "جسمك ما فيه جفاف كبير، بس أكثر من إجابة تقول إنه يتهيج من بعض المنتجات." };
  else if ((s.dry || 0) < 35 && !dryRegions.length) type = { key: "normal", ar: "بشرة جسم طبيعية", en: "Normal Skin", x: "جلد جسمك مرتاح بشكل عام، ويكفيه روتين بسيط." };
  else type = { key: "mild", ar: "جفاف خفيف", en: "Mild Dryness", x: "فيه جفاف خفيف يتحسن بالترطيب المنتظم." };

  const tags = [];
  if (complete) {
    if (sens.flag && type.key !== "sensitive") tags.push("مؤشرات حساسية");
    const roughR = regions.filter(r => r.ok && r.rough >= 60).map(r => r.ar);
    if (roughR.length) tags.push(`خشونة في ${roughR.join(" و")}`);
    if (s.sun >= 70) tags.push("تعرض يومي للشمس");
  }
  const concerns = [];
  if (complete && type.key === "uncertain") concerns.push("ما نقدر نحدد المشاكل بثقة لأن الإجابات متعارضة");
  else if (complete) {
    if (s.dry >= 55) concerns.push("جفاف في أغلب الجسم");
    if (dryRegions.length) concerns.push(`جفاف في: ${dryRegions.map(r => r.ar).join("، ")}`);
    const roughList = regions.filter(r => r.ok && r.rough >= 60).map(r => r.ar);
    if (roughList.length) concerns.push(`خشونة في: ${roughList.join("، ")}`);
    if (sens.flag) concerns.push("الجلد يتهيج من بعض المنتجات");
    if (s.sun >= 50) concerns.push("تعرض متكرر للشمس");
    if (!concerns.length) concerns.push("ما فيه مشكلة واضحة، حافظ على الترطيب والحماية");
  }
  const r = { kind: "body", complete, total: BODY_Q.length, scores: s, evidence: ev, type, tags, sens, regions, contradictions: contra, concerns, confidence: confidenceOf(conf, reasons, contra.length) };
  r.recs = complete ? bodyRecs(r) : null;
  return r;
}

/* =====================================================================
   RECOMMENDATIONS — Saudi climate (heat, strong UV, sweat, AC, dryness)
   Categories only. Real NMA products can be added to PRODUCTS below.
   ===================================================================== */
/* Product hook: fill with real NMA products only. Never invent products.
   Schema: { name, category, url, note } — category must match a key below. */
const PRODUCTS = [];
const CAT = {
 faceCleanser: "غسول وجه", faceMoist: "مرطب وجه", faceSPF: "واقي شمس للوجه", faceAcne: "منتج للحبوب", faceSerum: "سيروم ترطيب", facePores: "منتج يخفف ظهور المسام",
 bodyWash: "غسول جسم لطيف", bodyLotion: "لوشن جسم", bodyCream: "كريم جسم", handCream: "كريم يدين", footCream: "كريم قدمين", roughCare: "منتج للأكواع والركب الخشنة", bodySPF: "واقي شمس للجسم"
};
const productsFor = cat => PRODUCTS.filter(p => p.category === cat);

const SPF_HOWTO = [
 "حطه آخر خطوة في روتين الصباح، وقبل لا تطلع بربع ساعة تقريباً.",
 "الكمية: طول إصبعين تقريباً للوجه والرقبة. الكمية القليلة تحمي أقل.",
 "جدده كل ساعتين إذا كنت برا، وبعد التعرق أو السباحة أو مسح وجهك بالمنشفة.",
 "الواقي المقاوم للماء يتحمل 40 أو 80 دقيقة بس، فجدده بعدها.",
 "حتى في السيارة أو جنب الشباك تحتاجه، لأن بعض أشعة الشمس تعبر الزجاج."
];

function faceRecs(r) {
  const t = r.type.key === "mixed" ? r.type.a : r.type.key, s = r.scores, sens = r.sens.flag || (r.quick && r.sens.level === "single");   // quick: one signal is enough to be careful
  const base = { oily: "oily", combo: "combo", dry: "dry", normal: "normal" }[t] || "gentle";
  const routine = [], cats = [], spf = [];
  const ff = sens ? " بدون عطر" : "";
  routine.push({ when: "صباح ومساء", t: { oily: `غسول جل لطيف${ff}، مرتين باليوم بس.`, combo: `غسول جل لطيف${ff}.`, dry: `غسول كريمي لطيف${ff}، أو موية فاترة الصبح.`, normal: `غسول لطيف${ff}.`, gentle: `غسول لطيف${ff}.` }[base] });
  cats.push({ k: "faceCleanser", why: { oily: "قوام جل ينظف الدهون بدون ما ينشف", combo: "قوام جل خفيف", dry: "قوام كريمي ما يشد البشرة", normal: "لطيف ويحافظ على التوازن", gentle: "لطيف وبسيط" }[base] });
  routine.push({ when: "صباح ومساء", t: { oily: "مرطب خفيف بقوام جل، مكتوب عليه لا يسد المسام (Non-comedogenic).", combo: "مرطب خفيف لكل الوجه، وطبقة زيادة على الخدود إذا كانت جافة.", dry: "مرطب كريمي فيه سيراميد أو زبدة الشيا يحمي البشرة.", normal: "مرطب خفيف إلى متوسط.", gentle: "مرطب بسيط بدون عطر." }[base] });
  cats.push({ k: "faceMoist", why: { oily: "خفيف وما يزيد اللمعة", combo: "خفيف ويناسب أكثر من منطقة", dry: "غني ويحمي من الجفاف", normal: "يحافظ على الترطيب", gentle: "بسيط ومناسب لأغلب البشرات" }[base] });
  spf.push("SPF 50 أو 50+.", "مكتوب عليه واسع الطيف (Broad spectrum) يعني يحمي من UVA وUVB.");
  if (base === "oily" || base === "combo") spf.push("قوام خفيف (جل أو فلويد) وغير دهني.");
  if (base === "dry") spf.push("قوام مرطب (كريم).");
  if (sens) spf.push("بدون عطر. والواقي المعدني (زنك أوكسايد) غالباً ألطف على البشرة الحساسة.");
  spf.push("مقاوم للماء (Water resistant) إذا بتكون برا أو بتتعرق.");
  routine.push({ when: "الصباح", t: "واقي شمس SPF 50، حتى لو ما بتطلع كثير." });
  cats.push({ k: "faceSPF", why: "شمس السعودية قوية طول السنة" });
  if (s.acne >= 50) { routine.push({ when: "المساء، 2 إلى 3 مرات بالأسبوع", t: "منتج فيه ساليسيليك أسيد (BHA) أو نياسيناميد للحبوب. ابدأ بالتدريج." }); cats.push({ k: "faceAcne", why: "يساعد ينظف المسام ويقلل الحبوب" }); }
  else if (s.dehyd >= 50) { routine.push({ when: "قبل المرطب", t: "سيروم ترطيب فيه هيالورونيك أسيد أو جليسرين على بشرة رطبة شوي." }); cats.push({ k: "faceSerum", why: "يرجّع الماء للبشرة، وهذا غير الدهون" }); }
  if (s.pigment >= 50) routine.push({ when: "الصباح، قبل واقي الشمس", t: sens ? "منتج فيه نياسيناميد لتوحيد لون البشرة. وواقي الشمس أهم خطوة، لأن الشمس تغمّق التصبغات." : "منتج فيه فيتامين C أو نياسيناميد لتوحيد لون البشرة. وواقي الشمس أهم خطوة، لأن الشمس تغمّق التصبغات." });
  // Retinol: never suggested to teens or to sensitive skin; always with the pregnancy warning.
  const retinol = s.lines >= 50 && !sens && r.age !== "teen";
  if (retinol) routine.push({ when: "المساء، مرتين بالأسبوع في البداية", t: "منتج فيه ريتنول بتركيز منخفض للخطوط. لا يُستخدم أثناء الحمل أو التخطيط له أو الرضاعة إلا باستشارة طبيب." });
  else if (s.lines >= 50) routine.push({ when: "صباح ومساء", t: sens ? "للخطوط: ركّز على الترطيب وواقي الشمس. الريتنول ممكن يهيّج بشرتك، فاسأل طبيب الجلدية قبله." : "للخطوط: ركّز على الترطيب وواقي الشمس. في عمرك ما تحتاج ريتنول بدون استشارة طبيب." });
  const climate = [
    "المكيف ينشف البشرة، فلا تترك المرطب حتى لو بشرتك دهنية.",
    "مع الحر والعرق: اغسل وجهك بغسول لطيف بعد التعرق الكثير، ولا تفرك بقوة.",
    "استخدم موية فاترة مو حارة، لأن الحارة تنشف البشرة."
  ];
  if (base === "oily" || base === "combo") climate.push("ورق النشاف يشيل اللمعة خلال اليوم بدل ما تغسل وجهك كثير.");
  if (s.dehyd >= 50) climate.push("اشرب موية كفاية، وحط المرطب على بشرة رطبة شوي عشان يحبس الماء فيها.");
  if (retinol && s.acne >= 50) climate.push("لا تبدأ بمنتج الحبوب والريتنول مع بعض. ابدأ بواحد، وبعد ما تتعود بشرتك عليه أضف الثاني في ليلة مختلفة.");
  if (sens) climate.push("جرّب أي منتج جديد على جزء صغير يومين قبل ما تحطه على وجهك كله، واختر منتجات بدون عطر.");
  return { routine, climate, spf, spfHowto: SPF_HOWTO, categories: cats.map(c => ({ ...c, name: CAT[c.k], products: productsFor(c.k) })) };
}

function bodyRecs(r) {
  const s = r.scores, R = Object.fromEntries(r.regions.map(x => [x.k, x])), sens = r.sens.flag;
  const routine = [], cats = [], ff = sens ? " بدون عطر" : "";
  routine.push({ when: "كل شاور", t: `غسول جسم لطيف${ff} بدل الصابون القوي، وموية فاترة وشاور قصير.` });
  cats.push({ k: "bodyWash", why: "ينظف بدون ما يشيل الزيوت الطبيعية" });
  const heavy = s.dry >= 55 || r.type.key === "dry";
  routine.push({ when: "بعد الشاور", t: `${heavy ? "كريم جسم غني" : "لوشن جسم خفيف"}${ff} خلال 3 دقايق وجلدك لسا رطب شوي.` });
  cats.push(heavy ? { k: "bodyCream", why: "أثقل من اللوشن ويناسب الجفاف القوي" } : { k: "bodyLotion", why: "خفيف ويناسب الترطيب اليومي" });
  if (R.hands.ok && (R.hands.dry >= 50 || R.hands.rough >= 50)) { routine.push({ when: "بعد كل غسيل", t: "كريم يدين، وطبقة أثقل قبل النوم." }); cats.push({ k: "handCream", why: "اليدين تنغسل كثير وتجف أسرع" }); }
  if ((R.elbows.ok && R.elbows.rough >= 50) || (R.knees.ok && R.knees.rough >= 50)) { routine.push({ when: "3 مرات بالأسبوع", t: "كريم فيه يوريا (Urea) أو حمض اللاكتيك للأكواع والركب، يرطب ويقشر بلطف." }); cats.push({ k: "roughCare", why: "ينعّم الجلد الخشن والسميك" }); }
  if (R.feet.ok && (R.feet.rough >= 50 || R.feet.dry >= 50)) { routine.push({ when: "قبل النوم", t: "كريم قدمين فيه يوريا، والبس جوارب قطن بعده." }); cats.push({ k: "footCream", why: "الكعب يحتاج ترطيب أقوى" }); }
  if (s.sun >= 50) { routine.push({ when: "قبل الطلعة", t: "واقي شمس SPF 50 للأماكن المكشوفة مثل اليدين والذراعين والرقبة، وجدده كل ساعتين." }); cats.push({ k: "bodySPF", why: "تتعرض للشمس كثير" }); }
  const climate = [
    "المكيف ينشف الجلد، فرطّب جسمك مرتين باليوم إذا تحس بجفاف.",
    "بعد التعرق الكثير: خذ شاور سريع بموية فاترة ورطّب بعده.",
    "البس ملابس قطنية واسعة في الحر، تخفف الاحتكاك والحكة."
  ];
  if (sens) climate.push("ابتعد عن المقشرات القوية والليفة الخشنة، وجرّب أي منتج جديد على مكان صغير قبل.");
  return { routine, climate, spf: s.sun >= 50 ? ["SPF 50 أو 50+ وواسع الطيف (UVA وUVB).", "مقاوم للماء إذا بتتعرق أو بتسبح."] : [], spfHowto: s.sun >= 50 ? SPF_HOWTO.filter((_, i) => i !== 1) : [], categories: cats.map(c => ({ ...c, name: CAT[c.k], products: productsFor(c.k) })) };
}

/* =====================================================================
   T-ZONE PORE ANALYSIS (independent from skin type & oiliness)
   - One dimension only: pore visibility (pv). Oil answers here never feed
     the skin-type result, and skin-type answers never feed this one.
   - Regions: forehead, nose, chin, cheeks — each scored on its own.
   - "Small dots inside the pores" (blackheads / sebaceous filaments) is
     recorded as a separate note and adds NO pore-size evidence.
   - Pores do not open or close; tips only talk about how visible they look.
   ===================================================================== */
const T3 = ["forehead", "nose", "chin"];
const PORE_Q_ALL = [
 { id: "p1", t: "لما تنظر إلى أنفك وجبهتك في المرآة، كيف تشوف المسام؟",
   o: [
    { t: "واضحة وكثيرة، وأقدر أشوفها بسهولة.", g: [1, 1.2], r: [[["nose", "forehead"], 1, 1.2]] },
    { t: "موجودة لكن صغيرة ومش واضحة كثير.", g: [.45, 1.2], r: [[["nose", "forehead"], .45, 1.2]] },
    { t: "قليلة وشبه غير ظاهرة.", g: [.1, 1.2], r: [[["nose", "forehead"], .1, 1.2]] },
    { t: "ما أقدر أحدد.", unknown: true } ] },
 { id: "p2", t: "وين تلاحظ المسام بشكل أكبر؟",
   o: [
    { t: "في الأنف والجبهة والذقن.", g: [.8, .6], r: [[T3, .8, .8]] },
    { t: "في الأنف فقط.", g: [.5, .6], r: [[["nose"], .8, .8], [["forehead", "chin"], .2, .6]] },
    { t: "في الأنف والجبهة.", g: [.65, .6], r: [[["nose", "forehead"], .8, .8], [["chin"], .2, .6]] },
    { t: "ما ألاحظ مسام واضحة.", g: [0, 1], r: [[T3, 0, .8]] } ] },
 { id: "p3", t: "كيف يبدو شكل أنفك عن قرب؟",
   o: [
    { t: "فيه فتحات صغيرة كثيرة وواضحة.", g: [.9, 1], r: [[["nose"], 1, 1]] },
    { t: "فيه نقاط صغيرة داخل المسام.", dots: true },          // blackheads / sebaceous filaments: no size evidence
    { t: "سطحه ناعم والمسام شبه غير ظاهرة.", g: [.1, 1], r: [[["nose"], 0, 1]] },
    { t: "ما انتبهت لشكل المسام.", unknown: true } ] },
 { id: "p4", t: "هل تلاحظ أن المسام تكون أوضح لما تصير بشرتك دهنية؟",
   o: [
    { t: "نعم، تصير واضحة أكثر.", g: [.6, .4], oilLinked: "yes" },
    { t: "لا، حتى لو صار وجهي دهني تظل صغيرة.", g: [.15, .4], oilLinked: "no" },
    { t: "أحياناً.", g: [.45, .4], oilLinked: "some" },
    { t: "ما أعرف.", unknown: true } ] },
 { id: "p5", t: "هل تلاحظ أن المسام واضحة في خدودك أيضاً؟",
   o: [
    { t: "نعم، في الخدود ومنطقة الأنف والجبهة.", g: [.8, .5], r: [[["cheeks"], 1, 1.2], [["nose", "forehead"], .8, .5]] },
    { t: "لا، أغلبها في الأنف والجبهة.", r: [[["cheeks"], .15, 1], [["nose", "forehead"], .7, .5]] },
    { t: "مسام الخدود قليلة وصغيرة.", r: [[["cheeks"], .15, 1]] },
    { t: "ما أعرف.", unknown: true } ] },
 { id: "p6", t: "كيف تصف شكل بشرتك في منطقة الأنف والجبهة والذقن؟",
   o: [
    { t: "دهنية ولامعة، والمسام واضحة.", g: [.9, 1], r: [[T3, .9, .8]], tz: "oily" },
    { t: "دهنية ولامعة، لكن المسام صغيرة.", g: [.2, 1], r: [[T3, .2, .8]], tz: "oily" },
    { t: "عادية، والمسام غير واضحة.", g: [.1, 1], r: [[T3, .1, .8]], tz: "normal" },
    { t: "جافة أو مشدودة.", tz: "dry" } ] }                 // describes the surface, not pores: no pore evidence
];
/* v2 short form: 4 of the 6 original pore questions, text unchanged.
   Dropped: p4 (oil-linked, only fed a tip) and p5 (cheeks, outside the T-zone). */
const PORE_IDS = ["p1", "p2", "p3", "p6"];
const PORE_Q = PORE_IDS.map(id => PORE_Q_ALL.find(q => q.id === id));
const pa = (p, id) => p[PORE_IDS.indexOf(id)];

/* The order the customer sees: one merged face flow (age → oil → T-zone → pores → acne → lines/pigment → sensitivity).
   p = pore question (answers array p); every other id lives in answers array a. */
const FACE_FLOW = ["c1", "f1", "f3", "f8", "f6", "p6", "p1", "p2", "p3", "f5", "s2", "g1", "l1", "f7", "f9", "s1"];
const flowNo = id => FACE_FLOW.indexOf(id) + 1;
const PORE_REGIONS = [{ k: "forehead", ar: "الجبهة" }, { k: "nose", ar: "الأنف" }, { k: "chin", ar: "الذقن" }];
const PORE_MIN_W = 2;        // global: about two clear pore answers
const PORE_REGION_MIN_W = 1; // region: at least one direct answer about it
const PORE_CLASS = {
 prominent: { ar: "مسام واضحة وكثيرة", en: "Clearly visible / prominent pores", x: "المسام في منطقة T تبان بسهولة لما تشوف وجهك عادي في المراية." },
 moderate:  { ar: "مسام متوسطة الظهور", en: "Moderately visible pores", x: "المسام تبان شوي، خصوصاً عن قرب أو لما تزيد الدهون." },
 small:     { ar: "مسام صغيرة أو غير واضحة", en: "Small / barely visible pores", x: "المسام بالكاد تبان، حتى في منطقة T." },
 insufficient: { ar: "نحتاج معلومات أكثر عن المسام", en: "Insufficient information", x: "" }
};
const PORE_CONTRA = [
 { id: "PC1", test: p => pa(p, "p1") === 0 && pa(p, "p2") === 3, ar: "قلت إن المسام واضحة وكثيرة، وبعدها قلت إنك ما تلاحظ مسام واضحة." },
 { id: "PC2", test: p => pa(p, "p1") === 2 && pa(p, "p3") === 0, ar: "قلت إن المسام شبه غير ظاهرة، وبعدها قلت إن أنفك فيه فتحات كثيرة وواضحة." },
 { id: "PC3", test: p => pa(p, "p6") === 0 && (pa(p, "p1") === 2 || pa(p, "p3") === 2), ar: "قلت إن المسام في منطقة T واضحة، وفي سؤال ثاني قلت إنها شبه غير ظاهرة." },
 { id: "PC4", test: p => pa(p, "p6") === 1 && pa(p, "p1") === 0 && pa(p, "p3") === 0, ar: "قلت إن مسامك صغيرة، بس في سؤالين قبلها قلت إنها واضحة وكثيرة." }
];
const poreClassOf = p => p >= 65 ? "prominent" : p >= 35 ? "moderate" : "small";

function assessPores(answers) {
  const p = answers || [];
  const G = { sw: 0, swv: 0, pts: [], qs: new Set() }, R = {};
  let unknown = 0, dots = false, oilLinked = null, tz = null;
  PORE_Q.forEach((q, i) => {
    const ai = p[i]; if (ai == null) return;
    const o = q.o[ai];
    if (o.unknown) { unknown++; return; }
    if (o.dots) dots = true;
    if (o.oilLinked) oilLinked = o.oilLinked;
    if (o.tz) tz = o.tz;
    if (o.g) { G.sw += o.g[1]; G.swv += o.g[0] * o.g[1]; G.pts.push(o.g); G.qs.add(q.id); }
    for (const [regs, v, w] of (o.r || [])) for (const r of regs) add(R, r, "pv", v, w, q.id);
  });
  const complete = PORE_Q.every((_, i) => p[i] != null);
  const contra = complete ? PORE_CONTRA.filter(c => c.test(p)).map(c => ({ id: c.id, ar: c.ar })) : [];
  const enough = G.sw >= PORE_MIN_W;
  const score = enough ? Math.round(100 * G.swv / G.sw) : null;
  const regions = PORE_REGIONS.map(({ k, ar }) => {
    const e = R[k] && R[k].pv;
    const pct = e && e.sw >= PORE_REGION_MIN_W ? Math.round(100 * e.swv / e.sw) : null;
    return { k, ar, ok: pct != null, pv: pct, conflict: conflicted(e), n: e ? e.qs.size : 0 };
  });
  const reasons = []; let conf = 100;
  if (unknown) { conf -= 10 * unknown; reasons.push(`${unknown === 1 ? "سؤال واحد" : unknown === 2 ? "سؤالين" : unknown + " أسئلة"} جاوبت عليه بـ(ما أعرف)`); }
  if (contra.length) { conf -= 25 * contra.length; reasons.push("فيه إجابات متعارضة عن المسام"); }
  let key, why = "";
  if (!complete) key = "pending";
  else if (!enough) { key = "insufficient"; why = "أغلب إجاباتك (ما أعرف) أو ما تخص حجم المسام، فما نقدر نقدّر وضوحها."; }
  else if (contra.length >= 2) { key = "insufficient"; why = "إجاباتك عن المسام متعارضة، فما نبي نعطيك نتيجة غير موثوقة."; }
  else key = poreClassOf(score);
  // an unreliable overall result must not leak unreliable regional numbers
  if (key === "insufficient" && contra.length >= 2) regions.forEach(r => { r.ok = false; r.pv = null; });
  const top = regions.filter(r => r.ok && r.pv >= 60 && !r.conflict).sort((a, b) => b.pv - a.pv).map(r => r.ar);
  const tips = [];
  if (complete && key !== "insufficient") {
    tips.push("المسام ما تنفتح ولا تنقفل. حجمها يرجع غالباً للوراثة والعمر ونوع البشرة، والموية الحارة أو الباردة ما تغيّر حجمها.");
    if (key !== "small") {
      tips.push("غسول لطيف مرتين باليوم، ومنتج فيه ساليسيليك أسيد (BHA) 2 إلى 3 مرات بالأسبوع ينظف داخل المسام فتبان أقل.");
      tips.push("النياسيناميد ممكن يساعد يخفف شكل المسام واللمعة.");
    }
    if (oilLinked === "yes" || oilLinked === "some") tips.push("مسامك تبان أكثر مع الدهون، فورق النشاف خلال اليوم يخففها بسرعة.");
    tips.push("واقي الشمس يومياً، لأن الشمس مع الوقت تضعف الجلد حول المسام فتبان أكبر.");
    tips.push("لا تعصر الأنف ولا تفركه بقوة، هذا يهيّج البشرة ويخلي المسام أوضح.");
  }
  const notes = [];
  if (dots) notes.push("النقاط الصغيرة داخل مسام الأنف غالباً تكون خيوط دهنية (Sebaceous filaments) أو رؤوس سوداء. هذا شي طبيعي وما يعني إن مسامك واسعة، فما حسبناه في حجم المسام. الـBHA يساعد عليها، وعصرها يهيّج البشرة.");
  if (tz === "dry") notes.push("وصفت منطقة T بأنها جافة أو مشدودة. هذا وصف لسطح البشرة، فما حسبناه في حجم المسام.");
  if (oilLinked === "no" && tz === "oily") notes.push("بشرتك في منطقة T دهنية لكن المسام تظل صغيرة. هذا طبيعي: الدهون ووضوح المسام صفتين مختلفتين.");
  return {
    kind: "pores", complete, answered: p.filter(v => v != null).length, total: PORE_Q.length,
    score: key === "insufficient" || key === "pending" ? null : score, key, cls: { key, ...PORE_CLASS[key === "pending" ? "insufficient" : key] }, why, regions, top, dots, oilLinked, tz,
    evidence: G.qs.size, contradictions: contra, notes, tips,
    confidence: confidenceOf(conf, reasons, contra.length)
  };
}

/* Method description for the "how we calculate" panel, built from the data itself */
function method(kind) {
  const Q = kind === "face" ? FACE_Q : BODY_Q.concat(BODY_OPT);
  const out = {};
  Q.forEach((q, i) => {
    const label = q.id.startsWith("o") ? `سؤال اختياري ${q.id.slice(1)}` : `سؤال ${kind === "face" ? flowNo(q.id) : i + 1}`;
    for (const d in q.w) (out[d] = out[d] || []).push(`${label} (وزن ${q.w[d]})`);
    q.o.forEach(o => { for (const d in (o.x || {})) { (out[d] = out[d] || []); if (!out[d].some(s => s.startsWith(label))) out[d].push(`${label} (وزن ${o.x[d][1]})`); } });
  });
  return out;
}

const API = { FACE_Q, FACE_Q_ALL, FACE_IDS, PORE_Q_ALL, PORE_IDS, FACE_FLOW, QUICK_FLOW, flowNo, BODY_Q, BODY_OPT, PORE_Q, FACE_REGIONS, BODY_REGIONS, PORE_REGIONS, assessFace, assessQuick, assessBody, assessPores, method, LEVEL, LEVEL_AR, NEED_AR, PRODUCTS, CAT };
if (typeof module !== "undefined" && module.exports) module.exports = API; else root.NMA = API;
})(typeof window !== "undefined" ? window : globalThis);
