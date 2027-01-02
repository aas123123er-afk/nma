/* NMA platform UI: routing, quizzes, live maps, result dashboards.
   Scoring lives in engine.js (window.NMA). */
{
const E = window.NMA;
const $ = s => document.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const LITE = document.documentElement.classList.contains("lite");   // in-store screen (?lite), set in index.html
const KEY = "nma-assess-v3";   // v3: quick + detailed face forms (answer options changed, so older answers are not reused)
// "quick" and "face" (= detailed) both hold face answers in the same shape; "up" = detailed form continued from the quick one.
const fresh = k => k === "body" ? { a: [], o: [], c: 0, done: false } : { a: [], p: [], c: 0, done: false, up: false };
let S = { quick: fresh("quick"), face: fresh("face"), body: fresh("body") }, undo = null, dir = 0;
try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); localStorage.removeItem("nma-assess-v2"); if (s && s.quick && s.face && s.body) { S.quick = { ...fresh("quick"), ...s.quick }; S.face = { ...fresh("face"), ...s.face }; S.body = { ...fresh("body"), ...s.body }; } } catch (e) {}
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) {} };

/* Theme toggle: light (white + pink, default) ↔ dark. Choice is kept on this device only. */
const themeBtn = $("#themeBtn"), themeMeta = $("meta[name=theme-color]");
const setTheme = t => {
  document.documentElement.dataset.theme = t;
  themeMeta.content = t === "dark" ? "#12070d" : "#fffafb";
  themeBtn.setAttribute("aria-pressed", String(t === "dark"));
};
setTheme("light");   // every visit starts light; the toggle works for this visit only
themeBtn.addEventListener("click", () => setTheme(document.documentElement.dataset.theme === "dark" ? "light" : "dark"));

const OPT_START = E.BODY_Q.length;          // body step 9 = optional intro
// Each face form is a flow of steps. A step points into S[k].a ("a", skin questions) or S[k].p ("p", pore questions).
const toFlow = ids => ids.map(id => id[0] === "p" ? ["p", E.PORE_IDS.indexOf(id)] : ["a", E.FACE_IDS.indexOf(id)]);
const FLOWS = { quick: toFlow(E.QUICK_FLOW), face: toFlow(E.FACE_FLOW), body: E.BODY_Q.map((_, i) => ["a", i]) };
const isFace = k => k !== "body";
const META = {
  quick: { ar: "التحليل السريع للوجه", en: "Quick Facial Skin Analysis", short: "الوجه السريع" },
  face: { ar: "التحليل التفصيلي للوجه", en: "Detailed Facial Skin Analysis", short: "الوجه التفصيلي" },
  body: { ar: "تحديد بشرة الجسم بالأسئلة", en: "Body Skin Analysis Questionnaire", short: "الجسم", desc: "تعرف على حالة بشرة جسمك، والمناطق التي تحتاج إلى الترطيب والعناية الخاصة." }
};
const LETTERS = ["أ", "ب", "ج", "د", "هـ"];
const qn = n => n === 1 ? "سؤال واحد" : n === 2 ? "سؤالين" : n <= 10 ? `${n} أسئلة` : `${n} سؤال`;
const has = (k, [src, i]) => S[k][src][i] != null;
const firstMissing = k => FLOWS[k].findIndex(st => !has(k, st));
const complete = k => firstMissing(k) === -1;
const answeredAll = k => FLOWS[k].filter(st => has(k, st)).length;
const totalAll = k => FLOWS[k].length;
const assess = k => k === "quick" ? E.assessQuick(S.quick.a, S.quick.p) : k === "face" ? E.assessFace(S.face.a) : E.assessBody(S.body.a, S.body.o);
const lvl = p => p == null ? "" : E.LEVEL_AR[E.LEVEL(p)];

/* ---------------- maps ---------------- */
function zoneAttrs(r, kind) {
  if (!r || !r.ok) return "";
  let s = "na";
  if (kind === "face" && r.oil != null && r.oil >= 60) s = "oily";
  else if (r.dry != null) s = r.dry >= 60 ? "dry" : r.dry >= 35 ? "drylite" : "ok";
  return ` data-s="${s}" data-c="${r.conflict ? 1 : 0}" data-sens="${typeof r.sens === "number" && r.sens >= 50 && (r.sensN || 0) >= 2 ? 1 : 0}"`;
}
function faceSVG(res) {
  const R = Object.fromEntries(res.regions.map(r => [r.k, r])), z = k => zoneAttrs(R[k], "face");
  return `<svg viewBox="-70 -40 440 460" role="img" aria-label="خريطة الوجه: تتلوّن كل منطقة حسب إجاباتك">
  <g class="rings" fill="none" stroke="rgba(185,61,102,.32)"><circle cx="150" cy="190" r="212" fill="url(#gDish)" stroke-width="1.5"/><circle cx="150" cy="190" r="190" stroke-dasharray="2 9" stroke-width="2"/><circle cx="150" cy="190" r="228" stroke-dasharray="1 5" opacity=".6"/><path d="M150 -22 v16 M150 386 v16 M-62 190 h16 M346 190 h16" stroke-width="2"/></g>
  <ellipse cx="158" cy="200" rx="118" ry="150" fill="rgba(0,0,0,.35)"/>
  <ellipse cx="150" cy="190" rx="118" ry="150" fill="url(#gFace)" stroke="#4a1636" stroke-width="2"/>
  <rect class="z"${z("forehead")} x="72" y="64" width="156" height="58" rx="29"/>
  <rect class="z"${z("nose")} x="128" y="126" width="44" height="100" rx="22"/>
  <ellipse class="z"${z("chin")} cx="150" cy="306" rx="44" ry="22"/>
  <ellipse class="z"${z("cheekR")} cx="88" cy="222" rx="38" ry="44"/>
  <ellipse class="z"${z("cheekL")} cx="212" cy="222" rx="38" ry="44"/>
  <g stroke="#4a1636" stroke-width="3" stroke-linecap="round" fill="none"><path d="M88 152 q14 -8 28 0"/><path d="M184 152 q14 -8 28 0"/><path d="M122 268 q28 16 56 0"/></g>
  <g stroke="var(--rose)" stroke-width="1.2" fill="none"><path d="M226 78 L284 30 h24"/><path d="M172 150 L250 112 h58"/><path d="M194 312 L262 352 h46"/><path d="M60 236 L4 272 h-8"/><path d="M240 236 L292 262 h16"/></g>
  <text class="lab" x="366" y="22" text-anchor="start">الجبهة</text><text class="lab" x="366" y="104" text-anchor="start">الأنف</text>
  <text class="lab" x="366" y="344" text-anchor="start">الذقن</text><text class="lab" x="-66" y="264" text-anchor="end">خد يمين</text><text class="lab" x="366" y="254" text-anchor="start">خد يسار</text>
  </svg>`;
}
function bodySVG(res) {
  const R = Object.fromEntries(res.regions.map(r => [r.k, r])), z = k => zoneAttrs(R[k], "body");
  const side = (m) => `<g transform="${m}">
    <rect class="z"${z("arms")} x="80" y="92" width="24" height="72" rx="12"/>
    <circle class="z"${z("elbows")} cx="92" cy="174" r="12"/>
    <rect class="z"${z("arms")} x="82" y="186" width="22" height="62" rx="11"/>
    <ellipse class="z"${z("hands")} cx="93" cy="266" rx="13" ry="17"/>
    <rect class="z"${z("legs")} x="117" y="240" width="30" height="92" rx="15"/>
    <circle class="z"${z("knees")} cx="132" cy="344" r="14"/>
    <rect class="z"${z("legs")} x="119" y="358" width="26" height="72" rx="13"/>
    <ellipse class="z"${z("feet")} cx="128" cy="442" rx="20" ry="11"/></g>`;
  return `<svg viewBox="0 0 300 470" role="img" aria-label="خريطة الجسم: تتلوّن كل منطقة حسب إجاباتك">
  <ellipse cx="150" cy="458" rx="90" ry="10" fill="rgba(0,0,0,.3)"/>
  <circle cx="150" cy="46" r="28" fill="url(#gFace)" stroke="#4a1636" stroke-width="2"/>
  <rect x="140" y="72" width="20" height="14" fill="#f3d2d8"/>
  <g fill="#f8e3e3">${side("")}${side("translate(300 0) scale(-1 1)")}</g>
  <rect class="z"${z("general")} x="108" y="84" width="84" height="152" rx="34"/>
  <g stroke="var(--rose)" stroke-width="1.1" fill="none"><path d="M80 120 H44"/><path d="M80 174 H44"/><path d="M80 266 H44"/><path d="M192 150 H256"/><path d="M183 344 H256"/><path d="M171 400 H256"/><path d="M192 442 H256"/></g>
  <g class="lab" text-anchor="middle" style="font-size:13px"><text x="24" y="124">ذراع</text><text x="24" y="178">كوع</text><text x="24" y="270">يد</text><text x="278" y="154">الجسم</text><text x="278" y="348">ركبة</text><text x="278" y="404">ساق</text><text x="278" y="446">قدم</text></g>
  </svg>`;
}
const legend = kind => `<ul class="legend">
  ${kind === "face" ? `<li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="url(#gShine)"/></svg>دهون ولمعان</li>` : ""}
  <li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#fff8f4"/><circle cx="9" cy="9" r="8" fill="url(#pDry)"/></svg>جفاف</li>
  <li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#fff8f4"/><circle cx="9" cy="9" r="8" fill="url(#pDryLite)"/></svg>جفاف خفيف</li>
  <li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#e8c9d0"/></svg>مرتاحة</li>
  ${kind === "body" ? `<li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="#e8c9d0" stroke="#d64d78" stroke-width="3"/></svg>مؤشرات حساسية</li>` : ""}
  <li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="none" stroke="#b93d66" stroke-dasharray="3 3" stroke-width="2"/></svg>معلومات ناقصة</li></ul>`;
const mapOf = (k, res) => k === "face" ? faceSVG(res) : bodySVG(res);
function mapBlock(k) {
  if (k === "quick") return "";   // five answers are too few to colour a map
  const st = stepInfo(k);
  if (k === "face" && st.kind === "pore") return `<div id="map">${poreSVG(E.assessPores(S.face.p))}</div><figcaption>كل ما زادت النقاط، كانت المسام أوضح في المنطقة</figcaption>${poreLegend}`;
  return `<div id="map">${mapOf(k, assess(k))}</div><figcaption>${k === "face" ? "وجهك يتلوّن مع إجاباتك (يمين ويسار وجهك أنت)" : "جسمك يتلوّن مع إجاباتك"}</figcaption>${legend(k)}`;
}
/* pore map: dot density per region (deterministic) */
function dotsIn(cx, cy, rx, ry, pv, seed) {
  if (pv == null) return "";
  const step = 15 - pv / 100 * 8, r = .9 + pv / 100 * 1.9, out = [];
  let i = 0;
  for (let y = cy - ry; y <= cy + ry; y += step) for (let x = cx - rx; x <= cx + rx; x += step) {
    i++; const jx = Math.sin(i * 12.9898 + seed) * 43758.5453 % 1 * step * .6, jy = Math.sin(i * 78.233 + seed) * 12345.678 % 1 * step * .6;
    const px = x + jx, py = y + jy;
    if (((px - cx) / rx) ** 2 + ((py - cy) / ry) ** 2 <= .86 && (pv >= 35 || i % 3 === 0)) out.push(`<circle cx="${px.toFixed(1)}" cy="${py.toFixed(1)}" r="${r.toFixed(2)}"/>`);
  }
  return out.join("");
}
function poreSVG(pr) {
  const R = Object.fromEntries(pr.regions.map(r => [r.k, r]));
  const zone = (k, shape, cx, cy, rx, ry, seed) => {
    const r = R[k], ok = r && r.ok;
    return `<g>${shape.replace("/>", ` class="pz" ${ok ? "" : 'data-na="1"'}/>`)}<g fill="#6b2a4a">${ok ? dotsIn(cx, cy, rx, ry, r.pv, seed) : ""}</g></g>`;
  };
  return `<svg viewBox="-70 -40 440 460" role="img" aria-label="خريطة مسام الوجه: النقاط أكثر حيث المسام أوضح">
  <g class="rings" fill="none" stroke="rgba(185,61,102,.32)"><circle cx="150" cy="190" r="212" fill="url(#gDish)" stroke-width="1.5"/><circle cx="150" cy="190" r="190" stroke-dasharray="2 9" stroke-width="2"/></g>
  <ellipse cx="158" cy="200" rx="118" ry="150" fill="rgba(0,0,0,.35)"/>
  <ellipse cx="150" cy="190" rx="118" ry="150" fill="url(#gFace)" stroke="#4a1636" stroke-width="2"/>
  ${zone("forehead", '<rect x="72" y="64" width="156" height="58" rx="29"/>', 150, 93, 76, 27, 1)}
  ${zone("nose", '<rect x="128" y="126" width="44" height="100" rx="22"/>', 150, 176, 21, 48, 2)}
  ${zone("chin", '<ellipse cx="150" cy="306" rx="44" ry="22"/>', 150, 306, 42, 20, 3)}
  ${zone("cheeks", '<ellipse cx="88" cy="222" rx="38" ry="44"/>', 88, 222, 36, 42, 4)}
  ${zone("cheeks", '<ellipse cx="212" cy="222" rx="38" ry="44"/>', 212, 222, 36, 42, 5)}
  <g stroke="#4a1636" stroke-width="3" stroke-linecap="round" fill="none"><path d="M88 152 q14 -8 28 0"/><path d="M184 152 q14 -8 28 0"/><path d="M122 268 q28 16 56 0"/></g>
  <g stroke="var(--rose)" stroke-width="1.2" fill="none"><path d="M226 78 L284 30 h24"/><path d="M172 150 L250 112 h58"/><path d="M194 312 L262 352 h46"/><path d="M240 236 L292 262 h16"/></g>
  <text class="lab" x="366" y="22" text-anchor="start">الجبهة</text><text class="lab" x="366" y="104" text-anchor="start">الأنف</text>
  <text class="lab" x="366" y="344" text-anchor="start">الذقن</text><text class="lab" x="366" y="254" text-anchor="start">الخدود</text>
  </svg>`;
}
const poreLegend = `<ul class="legend"><li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#f8e3e3"/><g fill="#6b2a4a"><circle cx="5" cy="6" r="1.6"/><circle cx="11" cy="5" r="1.6"/><circle cx="8" cy="10" r="1.6"/><circle cx="13" cy="11" r="1.6"/><circle cx="5" cy="13" r="1.6"/></g></svg>مسام واضحة</li><li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="8" fill="#f8e3e3"/><g fill="#6b2a4a"><circle cx="7" cy="7" r="1"/><circle cx="12" cy="11" r="1"/></g></svg>مسام صغيرة</li><li><svg viewBox="0 0 18 18" aria-hidden="true"><circle cx="9" cy="9" r="7" fill="none" stroke="#b93d66" stroke-dasharray="3 3" stroke-width="2"/></svg>معلومات ناقصة</li></ul>`;

/* ---------------- HOME ---------------- */
const I = (n, c) => window.nmaIcon(n, c);
function statusOf(k) {
  const n = answeredAll(k), T = totalAll(k);
  if (S[k].done && complete(k)) return ["done", "مكتمل، نتيجتك جاهزة"];
  if (n) return ["part", `جاوبت على ${n} من ${T}`];
  return ["", "ما بديت"];
}
const DISCLAIMER = "هذا التحليل تقديري ويعتمد على إجاباتك، ولا يُعد تشخيصاً طبياً أو بديلاً عن استشارة طبيب الجلدية.";
function renderHome() {
  const btns = (k, start, ghost) => {
    const [cls] = statusOf(k), g = ghost ? " ghost" : "";
    return cls === "done"
      ? `<a class="btn${g}" href="#${k}-result">اعرض النتيجة</a><button type="button" class="link" data-act="restart" data-k="${k}">أعد الاختبار</button>`
      : cls === "part"
        ? `<a class="btn${g}" href="#${k}">كمّل الأسئلة</a><button type="button" class="link" data-act="restart" data-k="${k}">ابدأ من جديد</button>`
        : `<a class="btn${g}" href="#${k}">${start}</a>`;
  };
  const status = k => { const [cls, txt] = statusOf(k); return `<p class="status ${cls}"><i aria-hidden="true"></i>${txt}</p>`; };
  const ticks = l => `<ul>${l.map(b => `<li>${I("check")}${b}</li>`).join("")}</ul>`;
  const mode = (k, name, meta, x, ghost) => `<div class="mode"><h3>${name}<small>${meta}</small></h3><p>${x}</p>${statusOf(k)[0] ? status(k) : ""}<div class="acts">${btns(k, "ابدأ " + name, ghost)}</div></div>`;
  const faceCard = `<article class="choice rv" style="--i:5"><span class="ib">${I("questionnaire")}</span><h2>تحليل بشرة الوجه<span class="en" translate="no">Facial Skin Analysis</span></h2><p>لو تبي غسول أو كريم للوجه. اختر الطريقة اللي تناسبك:</p>
      ${mode("quick", "التحليل السريع", `${totalAll("quick")} أسئلة`, "نوع بشرتك، ومؤشرات الحساسية والحبوب.", false)}
      ${mode("face", "التحليل التفصيلي", `${totalAll("face")} سؤال`, "نتيجة أدق، ومعها المسام والتصبغات والخطوط.", true)}</article>`;
  const bodyCard = `<article class="choice rv" style="--i:6"><span class="ib">${I("body")}</span><h2>${META.body.ar}<span class="en" translate="no">${META.body.en}</span></h2><p>${META.body.desc}</p>
      ${ticks(["9 أسئلة + سؤالين اختياريين", "لو تبي لوشن أو منتج للجسم", "نتيجة لكل منطقة: اليدين، الأكواع، الركب، القدمين…"])}
      ${LITE && !statusOf("body")[0] ? "" : status("body")}<div class="acts">${btns("body", "ابدأ الأسئلة", false)}</div></article>`;
  return `<section class="band dark waved home" aria-labelledby="h-home"><div class="wrap">
    <div class="hero"><div>
    <h1 id="h-home" tabindex="-1"><span class="w" style="--i:0">اعرف</span> <span class="w" style="--i:1">نوع</span> <span class="w g" style="--i:2">بشرتك</span></h1>
    <p class="sub rv" style="--i:3">جاوب على أسئلة بسيطة عن وجهك أو جسمك، وتعرف نوع بشرتك خلال دقايق. بعدها ورِّ النتيجة لموظف خدمة العملاء.</p>
    <p class="notice rv" style="--i:4" role="note">${I("info")}<span><strong>تنبيه:</strong> ${DISCLAIMER}</span></p></div></div>
    <div class="choices">${faceCard}${bodyCard}</div>
    <p class="both">ما يلزم تسوي الاثنين. اختر حسب المنتج اللي تبيه، والموظف يساعدك.</p>
    ${undoBanner(null)}
  </div><svg class="wave" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70 C 240 10 480 110 760 60 S 1200 20 1440 64 V110 H0Z" fill="var(--bg)"/></svg></section>`;
}
function undoBanner(k) {
  if (LITE || !undo || (k && undo.k !== k)) return "";   // shared screen: undo would bring back the previous visitor's result
  return `<p class="undo" id="undo">انمسحت إجابات اختبار ${META[undo.k].short}. <button type="button" class="link" data-act="undo">تراجع</button></p>`;
}

/* ---------------- QUIZ ---------------- */
function stepInfo(k) {
  const s = S[k], c = s.c;
  if (k === "body" && c === OPT_START) return { kind: "intro" };
  if (k === "body" && c > OPT_START) { const i = c - OPT_START - 1; return { kind: "opt", i, q: E.BODY_OPT[i], val: s.o[i] }; }
  if (isFace(k)) { const F = FLOWS[k], [src, i] = F[Math.min(c, F.length - 1)]; return src === "p" ? { kind: "pore", i, q: E.PORE_Q[i], val: s.p[i] } : { kind: "main", i, q: E.FACE_Q[i], val: s.a[i] }; }
  return { kind: "main", i: c, q: E.BODY_Q[c], val: s.a[c] };
}
/* Next step in a flow. After upgrading from the quick form, questions already answered there are skipped. */
function nextStep(k) {
  let c = S[k].c + 1;
  if (S[k].up) while (c < FLOWS[k].length && has(k, FLOWS[k][c])) c++;
  return c;
}
function questionHTML(q, val, hint) {
  return `<fieldset class="${dir ? "in" : ""}" style="--dx:${dir < 0 ? 18 : -18}px"><legend id="qfocus" tabindex="-1">${esc(q.t)}</legend><p class="hint">${hint}</p>${q.o.map((o, j) => `<label class="opt" style="--i:${j}"><b class="lt" aria-hidden="true">${LETTERS[j]}</b><span class="tx">${esc(o.t)}</span><input type="radio" name="q" value="${j}"${val === j ? " checked" : ""}></label>`).join("")}</fieldset>`;
}
/* One progress bar for every step. `full` = body optional part (main questions already done), so the bar stays full. */
const barHTML = (n, T, full) => `<div class="bar" id="bar" role="progressbar" aria-label="تقدّم الاختبار" aria-valuemin="0" aria-valuemax="${T}" aria-valuenow="${n}"><i${full ? "" : ' id="barI"'} style="width:${full ? 100 : n / T * 100}%"></i></div>`;
function progHTML(k) {
  const st = stepInfo(k), T = totalAll(k), n = answeredAll(k);
  const lbl = isFace(k) ? `سؤال ${Math.min(S[k].c, T - 1) + 1} من ${T}${st.kind === "pore" ? " · المسام" : ""}`
    : st.kind === "main" ? `سؤال ${st.i + 1} من ${T}`
    : st.kind === "opt" ? `سؤال اختياري ${st.i + 1} من ${E.BODY_OPT.length}` : "الأسئلة الأساسية خلصت";
  return `<div class="prog"><span>${lbl}</span><span id="done">جاوبت على ${n} من ${T}</span></div>${barHTML(n, T, !isFace(k) && st.kind !== "main")}`;
}
function quizCard(k) {
  const st = stepInfo(k), s = S[k];
  if (st.kind === "intro") return `<div class="quiz optintro">${progHTML(k)}
    <h2 tabindex="-1" id="qfocus">سؤالين اختياريين لدقة أكثر</h2>
    <p>الأسئلة الأساسية ما سألت عن <b>الذراعين</b> و<b>القدمين</b>. إذا جاوبت عليهم نقدر نعطيك نتيجة لكل منطقة منهم، وإذا لا، بنقول لك إن المعلومات ناقصة بدل ما نخمّن.</p>
    <ul><li>سؤال عن بشرة الذراعين</li><li>سؤال عن القدمين والكعوب</li></ul>
    ${undoBanner(k)}
    <div class="qnav"><button type="button" class="btn ghost" data-act="back">السابق</button><div class="acts"><button type="button" class="btn ghost" data-act="finish">اعرض النتيجة الحين</button><button type="button" class="btn" data-act="optyes">جاوب على السؤالين</button></div></div></div>`;
  const last = isFace(k) ? nextStep(k) >= FLOWS[k].length : st.kind === "main" ? false : st.i === E.BODY_OPT.length - 1;
  const hint = st.kind === "opt" ? "سؤال اختياري. اختر إجابة وحدة أو اضغط تخطي." : st.kind === "pore" ? "عن منطقة T (الجبهة والأنف والذقن). اختر إجابة وحدة." : st.q.h || "اختر إجابة وحدة.";
  return `<form class="quiz" id="qform" novalidate autocomplete="off">${progHTML(k)}
    <div id="qBox">${questionHTML(st.q, st.val, hint)}</div>
    <p class="err" id="err" role="alert"></p>${undoBanner(k)}
    <div class="qnav"><button type="button" class="btn ghost" data-act="back"${s.c === 0 ? ' style="visibility:hidden"' : ""}>السابق</button>
    <div class="acts">${st.kind === "opt" ? `<button type="button" class="btn ghost" data-act="skip">تخطي</button>` : ""}<button type="submit" class="btn">${last ? "اعرض النتيجة" : "التالي"}</button></div></div></form>`;
}
function renderQuiz(k) {
  const res = assess(k), m = META[k];
  return `<section class="band dark waved" aria-labelledby="h-quiz"><div class="wrap">
    <a class="backlink" href="#home">→ الرئيسية</a>
    <div class="qhead"><h1 id="h-quiz" tabindex="-1">${m.ar}</h1><span class="en" translate="no">${m.en}</span></div>
    ${isFace(k) ? `<nav class="modes" aria-label="طريقة تحليل الوجه">${[["quick", "سريع"], ["face", "تفصيلي"]].map(([x, n]) => `<a href="#${x}"${x === k ? ' aria-current="page"' : ""}>${n}<small>${totalAll(x)} ${totalAll(x) > 10 ? "سؤال" : "أسئلة"}</small></a>`).join("")}</nav>` : ""}
    <div class="qgrid${k === "quick" ? " solo" : ""}"><div id="qcard">${quizCard(k)}</div>
    <figure class="mapfig ${k === "body" ? "body-map" : ""}" id="mapfig"${k === "quick" ? " hidden" : ""}>${mapBlock(k)}</figure></div>
  </div><svg class="wave" viewBox="0 0 1440 110" preserveAspectRatio="none" aria-hidden="true"><path d="M0 70 C 240 10 480 110 760 60 S 1200 20 1440 64 V110 H0Z" fill="var(--bg)"/></svg></section>`;
}
function refreshQuiz(k, focusQ) {
  $("#qcard").innerHTML = quizCard(k); dir = 0;
  $("#mapfig").innerHTML = mapBlock(k);
  if (focusQ) $("#qfocus")?.focus({ preventScroll: true });   // the question text (or the intro heading), so screen readers read the question before the options
}

/* ---------------- RESULT ---------------- */
const IND = {
  face: [
    ["oil", "الدهون", "#d9b26a", "قد إيش وجهك يطلّع دهون ويلمع."],
    ["dry", "الجفاف", "#b7a08a", "قد إيش وجهك ناقصه دهون، فيشد أو يتقشر."],
    ["dehyd", "نقص الماء", "#8fa9b8", "قد إيش بشرتك عطشانة للماء. ممكن يصير حتى لو بشرتك دهنية."],
    ["hyd", "الحاجة للترطيب", "#94ad9f", "أعلى رقم بين الجفاف ونقص الماء."],
    ["sens", "مؤشرات الحساسية", "#c58f9d", "قد إيش بشرتك تتأثر من الكريمات والعطور."],
    ["acne", "قابلية الحبوب", "#a99bb8", "قد إيش تطلع لك حبوب."],
    ["combo", "علامات البشرة المختلطة", "#c4a585", "قد إيش الأنف والجبهة يختلفون عن الخدود."],
    ["normal", "علامات البشرة العادية", "#a3a89a", "قد إيش وجهك متوازن ومرتاح."]
  ],
  body: [
    ["dry", "الجفاف العام", "#b7a08a", "قد إيش جلد جسمك يجف بشكل عام."],
    ["hyd", "الحاجة للترطيب", "#94ad9f", "قد إيش جسمك يحتاج ترطيب ويرجع له الجفاف."],
    ["rough", "الخشونة", "#a1887f", "خشونة الجلد، خصوصاً في الأكواع والركب واليدين والكعب."],
    ["sens", "مؤشرات الحساسية", "#c58f9d", "قد إيش جلدك يحك أو يحمر من المنتجات."],
    ["regDry", "جفاف مناطق معينة", "#c4a585", "فيه مناطق أنشف من غيرها."],
    ["regDiff", "اختلاف بين المناطق", "#9aa3b0", "قد إيش حالة جلدك تختلف من مكان لمكان."],
    ["sun", "التعرض للشمس", "#d9b26a", "قد إيش جسمك يتعرض للشمس."]
  ]
};
const DIM_AR = Object.fromEntries([...IND.face, ...IND.body].map(([k, ar]) => [k, ar]));
function indicators(k, res) {
  return `<ul class="ind ind2">${IND[k].map(([d, ar, col, x]) => {
    const p = res.scores[d], n = res.evidence[d] || 0;
    if (p == null) return `<li class="na"><b>${ar}</b><span class="v">نحتاج معلومات أكثر</span><span class="d">${x}</span></li>`;
    let extra = d === "hyd" && k === "face" ? `من ${qn(Math.max(res.evidence.dry || 0, res.evidence.dehyd || 0))}` : `من ${qn(n)}`;
    if (d === "sens") extra = res.sens.ar;
    return `<li><b>${ar}</b><span class="v">${p}%<small>${lvl(p)}</small></span><span class="t" aria-hidden="true"><i style="width:${p}%;background:${col}"></i></span><span class="d">${x} <span>(${esc(extra)})</span></span></li>`;
  }).join("")}</ul>`;
}
function regionCard(k, r, res) {
  if (!r.ok) {
    const opt = k === "body" && (r.k === "arms" || r.k === "feet") ? `<button type="button" class="link" data-act="goopt" data-i="${r.k === "arms" ? 0 : 1}">جاوب على سؤال عنها</button>` : "";
    return `<div class="reg na"><h4>${r.ar}</h4><p class="need">نحتاج معلومات أكثر عن هذه المنطقة.</p>${r.hint ? `<p class="hint2">${esc(r.hint)}</p>` : ""}${opt}</div>`;
  }
  const row = (label, p, col, single) => p == null ? "" : `<dt>${label}</dt><dd>${single ? "إشارة وحدة" : `${p}% · ${lvl(p)}`}</dd><span class="mini" aria-hidden="true"><i style="width:${p}%;background:${col}"></i></span>`;
  let rows = "";
  if (k === "face") {
    rows += row("الدهون", r.oil, "#d9b26a") + row("الجفاف", r.dry, "#b7a08a");
    if (r.hyd != null) rows += `<dt>الحاجة للترطيب</dt><dd>${E.NEED_AR[E.LEVEL(r.hyd)]}</dd>`;
    if (r.acne != null) rows += `<dt>قابلية الحبوب</dt><dd>${lvl(r.acne)}</dd>`;
    if (r.general) rows += `<dt>الحساسية</dt><dd>${esc(r.sens.ar)}</dd>`;
  } else {
    rows += row("الجفاف", r.dry, "#b7a08a") + row("الخشونة", r.rough, "#a1887f") + row("مؤشرات الحساسية", r.sens, "#c58f9d", r.sens >= 50 && r.sensN === 1);
    if (r.hyd != null) rows += `<dt>الحاجة للترطيب</dt><dd>${E.NEED_AR[E.LEVEL(r.hyd)]}</dd>`;
  }
  return `<div class="reg"><h4>${r.ar}</h4><dl>${rows}</dl>${r.conflict ? `<p class="warn">إجاباتك عن هذه المنطقة متعارضة، فخذ الأرقام بحذر.</p>` : ""}</div>`;
}

/* ---------------- PORE REPORT (independent from skin type) ---------------- */
function poreTop(pr) {
  if (!pr.complete) return `<p class="lbl">2. مسام منطقة T</p><h2 class="sm">ما جاوبت على قسم المسام</h2><p class="x">باقي أسئلة عن مسام الجبهة والأنف والذقن.</p><button type="button" class="btn" data-act="gopores">جاوب على أسئلة المسام</button>`;
  return `<p class="lbl">2. مسام منطقة T</p><h2 class="sm">${esc(pr.cls.ar)}</h2><span class="en" translate="no">${esc(pr.cls.en)}</span>
    <ul class="chips"><li class="conf">ثقة النتيجة: ${pr.confidence.ar}</li>${pr.top.length ? `<li>أوضحها: ${esc(pr.top.join("، "))}</li>` : ""}</ul>
    <p class="x">${esc(pr.key === "insufficient" ? pr.why : pr.cls.x)}</p>`;
}
function porePart(pr) {
  const head = `<div class="part" id="part2"><h2>2. تحليل مسام منطقة T</h2><p>T-Zone Pore Analysis · نتيجة مستقلة عن نوع البشرة والدهون</p></div>`;
  if (!pr.complete) return head + `<div class="panel"><h3>ما جاوبت على أسئلة المسام</h3><p class="note">جاوب على أسئلة المسام الباقية عشان نطلع لك تحليل المسام. نتيجة نوع بشرتك ما بتتغير.</p><button type="button" class="btn" data-act="gopores">جاوب على أسئلة المسام</button></div>`;
  const ins = pr.key === "insufficient";
  const regCard = r => !r.ok
    ? `<div class="reg na"><h4>${r.ar}</h4><p class="need">نحتاج معلومات أكثر عن هذه المنطقة.</p></div>`
    : `<div class="reg"><h4>${r.ar}</h4><dl><dt>وضوح المسام</dt><dd>${r.pv}% · ${lvl(r.pv)}</dd><span class="mini" aria-hidden="true"><i style="width:${r.pv}%;background:#8a5a6e"></i></span><dt>التقدير</dt><dd>${r.pv >= 65 ? "واضحة" : r.pv >= 35 ? "متوسطة" : "صغيرة"}</dd></dl>${r.conflict ? `<p class="warn">إجاباتك عن هذه المنطقة متعارضة.</p>` : ""}${r.n === 1 ? `<p class="hint2">من إجابة وحدة عن هذه المنطقة.</p>` : ""}</div>`;
  return head + `
    <div class="panel half"><h3>مؤشر وضوح المسام</h3>
      ${ins ? `<p class="confv" style="font-size:28px">نحتاج معلومات أكثر</p><p>${esc(pr.why)}</p>`
        : `<p class="confv">${pr.score}% <small style="font-size:.5em">${esc(pr.cls.ar)}</small></p><div class="meter pm" aria-hidden="true"><i style="width:${pr.score}%"></i></div>
           <p class="scale"><span>صغيرة</span><span>متوسطة</span><span>واضحة</span></p>`}
      <p class="note"><b>تقدير تعليمي:</b> هذا الرقم محسوب من إجاباتك فقط، مو قياس طبي ولا تصوير لبشرتك. وهو مستقل عن الدهون: ممكن بشرتك تكون دهنية ومسامها صغيرة، أو العكس.</p>
      <p class="note">مبني على ${qn(pr.evidence)} عن حجم المسام. ثقة النتيجة: ${pr.confidence.ar} (${pr.confidence.pct}%).</p>
      ${pr.confidence.reasons.length ? `<ul class="list">${pr.confidence.reasons.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}</div>
    <div class="panel half"><h3>وين المسام أوضح؟</h3><p class="note">كل منطقة لحالها، لأن المسام ما تكون بنفس الشكل في كل الوجه.</p>
      <div class="regwrap pw"><div class="regmap">${poreSVG(pr)}${poreLegend}</div><div class="regs">${pr.regions.map(regCard).join("")}</div></div>
      ${pr.top.length && !ins ? `<p style="margin-top:12px"><b>أوضح المسام في:</b> ${esc(pr.top.join("، "))}</p>` : ""}</div>
    <div class="panel"><h3>ملاحظات ونصائح للمسام</h3>
      ${pr.contradictions.length ? `<div class="contra" style="margin:0 0 14px"><b>لاحظنا تعارض في إجاباتك عن المسام:</b><ul class="list">${pr.contradictions.map(c => `<li>${esc(c.ar)}</li>`).join("")}</ul></div>` : ""}
      ${pr.notes.length ? `<ul class="list">${pr.notes.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : ""}
      ${pr.tips.length ? `<h4>عشان تبان المسام أقل</h4><ul class="list">${pr.tips.map(n => `<li>${esc(n)}</li>`).join("")}</ul>` : `<p class="note">جاوب مرة ثانية على أسئلة المسام وأنت قدام مراية عشان نقدر نعطيك نتيجة.</p><button type="button" class="btn ghost" data-act="gopores">أعد أسئلة المسام</button>`}
    </div>`;
}
/* One question each, so these are words, never percentages */
const mark = p => p == null ? "نحتاج معلومات أكثر" : p >= 67 ? "واضحة" : p >= 34 ? "خفيفة" : "ما فيه علامات";
function concernPanel(res) {
  const s = res.scores, rows = [
    ["الحبوب", s.acne == null ? mark(null) : lvl(s.acne), "قد إيش تطلع لك حبوب."],
    ["التصبغات", mark(s.pigment), "كلف، نمش، بقع داكنة، أو لون غير موحد."],
    ["الخطوط أثناء الراحة", mark(s.lines), "خطوط تبان ووجهك مرتاح، غير خطوط الابتسامة والتعابير."]];
  return `<div class="panel"><h3>${I("spots")}مشاكل البشرة العامة</h3><p class="note">هذي مستقلة عن نوع البشرة، وممكن تكون مع أي نوع.</p>
    <div class="regs">${rows.map(([n, v, x]) => `<div class="reg"><h4>${n}</h4><p class="cv">${esc(v)}</p><p class="hint2">${x}</p></div>`).join("")}</div></div>`;
}
/* Example products (products.js), shown after the collapsed details, before the action buttons. Names only: no prices, stock or links. */
function suggestBlock(k, res, pr) {
  const P = window.NMA_PRODUCTS; if (!P) return "";
  const groups = isFace(k) ? P.faceSuggestions(res, pr) : P.bodySuggestions(res);
  if (!groups.length) return "";
  return `<section class="band sug" aria-labelledby="h-sug"><div class="wrap">
    <h2 id="h-sug">اقتراحات تناسب احتياجك</h2>
    <p class="sugnote">${I("info")}<span>المنتجات المعروضة هي أمثلة توضيحية فقط، حيث تتوفر لدينا تشكيلة واسعة ومتنوعة من المنتجات والخيارات لتناسب مختلف الاحتياجات. اسأل موظف خدمة العملاء عن الأنسب لك.</span></p>
    <div class="sgrid">${groups.map(g => `<div class="sgroup"><h3>${esc(g.name)}</h3><ul>${g.items.map(p => `<li><span class="sb">${esc(p.b)}</span><b dir="auto">${esc(p.n)}</b>${p.note ? `<small>${esc(p.note)}</small>` : ""}</li>`).join("")}</ul><p class="salt">هذه اقتراحات فقط، ويتوفر أنواع بديلة تناسب احتياجك.</p></div>`).join("")}</div>
  </div></section>`;
}
function renderResult(k) {
  const res = assess(k), m = META[k], t = res.type, rc = res.recs, other = isFace(k) ? "body" : S.face.done && complete("face") ? "face" : "quick", full = k !== "quick";
  const chips = [`<li class="conf">ثقة النتيجة: ${res.confidence.ar}</li>`].concat((res.tags || []).filter(x => x !== "مؤشرات حساسية").map(x => `<li>${esc(x)}</li>`));   // sensitivity has its own line below
  const acneP = isFace(k) ? res.scores.acne : null;
  const quick = `<ul class="quick" aria-label="ملخص سريع">
      <li><span>الحساسية</span><b>${esc(res.sens.ar)}</b></li>
      ${isFace(k) ? `<li><span>قابلية الحبوب</span><b>${acneP == null ? "نحتاج معلومات أكثر" : esc(lvl(acneP))}</b></li>` : ""}
      ${k === "face" ? `<li><span>التصبغات</span><b>${mark(res.scores.pigment)}</b></li><li><span>الخطوط أثناء الراحة</span><b>${mark(res.scores.lines)}</b></li>` : ""}</ul>`;
  const method = full ? E.method(k) : {};
  const pr = k === "face" ? E.assessPores(S.face.p) : null;
  return `<section class="band dark rtop" aria-labelledby="h-res"><div class="wrap">
    <a class="backlink" href="#home">→ الرئيسية</a>
    <h1 class="kick" id="h-res" tabindex="-1">${k === "body" ? "نتيجة تحليل بشرتك · الجسم" : `نتيجة ${m.ar}`}</h1>
    <p class="show">${I("info")}ورِّ هذي الشاشة لموظف خدمة العملاء، وهو يساعدك تختار المنتج المناسب.</p>
    ${k === "face" ? `<div class="duo"><div class="rb"><p class="lbl">1. نوع البشرة والدهون</p><h2>${esc(t.ar)}</h2><span class="en" translate="no">${esc(t.en)}</span>
      <ul class="chips">${chips.join("")}</ul><p class="x">${esc(t.x)}</p></div>
      <div class="rb rb2">${poreTop(pr)}</div></div>${quick}`
    : `<h2>${esc(t.ar)}</h2><span class="en" translate="no">${esc(t.en)}</span>
    <ul class="chips">${chips.join("")}</ul>
    <p class="x">${esc(t.x)}</p>${quick}`}
    ${full ? "" : `<div class="upgrade"><p><b>تبي نتيجة أدق؟</b> التحليل التفصيلي يضيف المسام والتصبغات والخطوط، ويتأكد أكثر من الحساسية. إجاباتك محفوظة وما نعيد عليك نفس الأسئلة.</p><button type="button" class="btn" data-act="upgrade">${S.face.done && complete("face") ? "اعرض النتيجة التفصيلية" : `كمّل للتحليل التفصيلي (${totalAll("face") - totalAll("quick")} سؤال)`}</button></div>`}
    <p class="estimate">${full ? "الأرقام في التفاصيل" : "هذي النتيجة"} تقديرات من إجاباتك على الأسئلة، مو قياسات مختبر أو جهاز. وهذا التقييم مو تشخيص طبي.</p>
  </div></section>
  <section class="band"><div class="wrap">
  <details class="more"><summary><span>عرض التفاصيل</span><small>${full ? "النسب، كل منطقة، الثقة، ونصائح العناية" : "الملاحظات، الثقة، ونصائح العناية"}</small></summary><div class="dash">
    ${k === "face" ? `<div class="part" id="part1"><h2>1. تحليل نوع البشرة والدهون</h2><p>Skin Type &amp; Oiliness Analysis</p></div>` : ""}
    ${full ? `<div class="panel"><h3>${I("shine")}المؤشرات</h3><p class="note">كل مؤشر مستقل عن الثاني، فما يلزم مجموعها يكون 100%. مثلاً ممكن بشرتك تكون دهنية وناقصها ماء بنفس الوقت.</p>${indicators(k, res)}</div>
    <div class="panel"><h3>${I("target")}حسب المنطقة</h3><p class="note">${k === "face" ? "كل منطقة من وجهك لحالها. الأسئلة ما فرّقت بين الخد اليمين واليسار، فلهم نفس التقدير. الحساسية تقدير عام للوجه كله." : "كل منطقة من جسمك لحالها، لأن حالة الجلد تختلف من مكان لمكان. ما نعطي نسبة لمنطقة ما عندنا عنها إجابة."}</p>
      <div class="regwrap"><div class="regmap">${mapOf(k, res)}${legend(k)}</div><div class="regs">${res.regions.map(r => regionCard(k, r, res)).join("")}</div></div></div>` : ""}
    ${k === "face" ? concernPanel(res) : ""}
    <div class="panel half"><h3>${I("alert")}أهم الملاحظات</h3><ul class="list">${res.concerns.map(c => `<li>${esc(c)}</li>`).join("")}</ul>
      <p class="note" style="margin-top:10px"><b>الحساسية:</b> ${esc(res.sens.text)} وتذكّر إن الحساسية ممكن تكون مع أي نوع بشرة.</p>
      ${(res.notes || []).length ? `<ul class="list">${res.notes.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}
      ${res.ageNote ? `<p class="note"><b>حسب عمرك:</b> ${esc(res.ageNote)}</p>` : ""}
      ${res.contradictions.length ? `<div class="contra"><b>لاحظنا تعارض في إجاباتك:</b><ul class="list">${res.contradictions.map(c => `<li>${esc(c.ar)}</li>`).join("")}</ul>عشان كذا خفّضنا الثقة. جرّب تعدّل إجاباتك على أساس حالتك المعتادة.</div>` : ""}</div>
    <div class="panel half"><h3>${I("check")}مستوى الثقة في النتيجة</h3><p class="confv">${res.confidence.pct}% <small style="font-size:.5em">${res.confidence.ar}</small></p>
      <div class="meter" aria-hidden="true"><i style="width:${res.confidence.pct}%"></i></div>
      ${res.confidence.reasons.length ? `<ul class="list">${res.confidence.reasons.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<p class="note">إجاباتك واضحة ومتناسقة.</p>`}
      <p class="note">الثقة تقيس وضوح إجاباتك، مو دقة طبية. ما نعطي أكثر من 95% لأن هذا تقدير.</p></div>
    <div class="panel half"><h3>${I("droplet")}نصائح عامة للعناية</h3><p class="note">لاختيار المنتج نفسه، اسأل موظف خدمة العملاء.</p><ol class="routine">${rc.routine.map(x => `<li><small>${esc(x.when)}</small>${esc(x.t)}</li>`).join("")}</ol>
      <h4>نصائح تناسب جو السعودية</h4><ul class="list">${rc.climate.map(x => `<li>${esc(x)}</li>`).join("")}</ul></div>
    <div class="panel half">${rc.spf.length ? `<h3>${I("sun")}واقي الشمس المناسب لك</h3><ul class="list">${rc.spf.map(x => `<li>${esc(x)}</li>`).join("")}</ul><h4>طريقة الاستخدام الصحيحة</h4><ul class="list">${rc.spfHowto.map(x => `<li>${esc(x)}</li>`).join("")}</ul>` : `<h3>واقي الشمس</h3><p class="note">قلت إن جسمك ما يتعرض للشمس كثير. إذا طلعت في الشمس، استخدم واقي SPF 50 على الأماكن المكشوفة.</p>`}</div>
    ${k === "face" ? porePart(pr) : ""}
    <div class="panel">
      <details class="how"><summary>كيف حسبنا النتيجة؟</summary>
        <ul class="list">
          <li>كل سؤال له <b>وزن</b> لكل مؤشر، حسب قد إيش يخبرنا عنه. وكل إجابة تعطي درجة من 0 إلى 1.</li>
          <li>النسبة = مجموع (الوزن × الدرجة) ÷ مجموع الأوزان للأسئلة اللي تخص المؤشر.</li>
          <li>المؤشرات مستقلة، فما يلزم مجموعها 100%.</li>
          <li>الجفاف (نقص الدهون) غير نقص الماء، ولكل واحد أسئلته.</li>
          <li>ما نقول إن عندك حساسية من إجابة وحدة. نحتاج ${isFace(k) ? "إجابتين" : "3 إجابات"} على الأقل تدل عليها${k === "face" ? "، إلا إذا قلت إن طبيب شخّصك من قبل" : ""}.</li>
          <li>(ما أدري) ما تنحسب لك ولا عليك، بس تقلل الثقة.</li>
          <li>ما نعطي نسبة لمنطقة ما عندنا عنها إجابات كافية.</li>
          <li>إذا لقينا إجابات متعارضة نخفّض الثقة، وإذا كثرت نعطيك (نتيجة غير مؤكدة) بدل ما نخمّن.</li>
          <li>هذي طريقة تقديرية مبنية على أسئلة، وليست مثبتة طبياً.</li>
          ${isFace(k) ? `<li>العمر والتصبغات والخطوط ما تدخل في حساب نوع البشرة. العمر نستخدمه للملاحظات والنصائح بس.</li>` : ""}
          ${full ? "" : `<li>التحليل السريع يحدد النوع من سؤالين أساسيين: إحساس وجهك بعد الغسيل، وشكل منطقة الأنف والجبهة والذقن. عشان كذا ثقته ما تتعدى 70%.</li>`}
          ${k === "face" ? `<li><b>المسام لها حساب مستقل:</b> أسئلة المسام الأربعة ما تدخل في نوع البشرة، وأسئلة نوع البشرة ما تدخل في المسام.</li>
          <li>النقاط الصغيرة داخل مسام الأنف (رؤوس سوداء أو خيوط دهنية) ما نحسبها كمسام واسعة.</li>
          <li>وصف منطقة T بأنها جافة أو مشدودة ما نحسبه في حجم المسام، لأنه وصف لسطح البشرة.</li>
          <li>مؤشر المسام يحتاج إجابتين واضحتين على الأقل، وإذا فيه تعارضين أو أكثر نقول (نحتاج معلومات أكثر).</li>
          <li>أوزان المسام: ${E.PORE_Q.map(q => `سؤال ${E.flowNo(q.id)}: ${[...new Set(q.o.filter(o => o.g).map(o => o.g[1]))].join(" أو ") || "بدون وزن (وصف فقط)"}`).join("، ")}.</li>` : ""}
        </ul>
        <p class="wt">${Object.entries(method).filter(([d]) => DIM_AR[d]).map(([d, l]) => `<b>${DIM_AR[d]}:</b> ${l.join("، ")}`).join("<br>")}</p>
      </details></div>
  </div></details>
  </div></section>
  ${suggestBlock(k, res, pr)}
  <section class="band"><div class="wrap">
    <div class="acts endacts">
      ${LITE ? `<button type="button" class="btn" data-act="clear">خلصت، امسح إجاباتي</button>` : `<button type="button" class="btn" data-act="pdf" data-k="${k}">${I("download")}حمّل النتيجة PDF</button>`}
      <a class="btn ghost" href="#${k}" data-act="edit" data-k="${k}">عدّل إجاباتك</a>
      <button type="button" class="btn ghost" data-act="restart" data-k="${k}">أعد ${isFace(k) ? "التحليل" : "اختبار الجسم"}</button>
      <a class="btn ghost" href="#${S[other].done && complete(other) ? other + "-result" : other}">${S[other].done && complete(other) ? `اعرض نتيجة ${isFace(other) ? "الوجه" : "الجسم"}` : `سوّ اختبار ${isFace(other) ? "الوجه" : "الجسم"}`}</a>
    </div>
  </div></section>`;
}

/* ---------------- one-page PDF (pdf.js draws it) ---------------- */
// Same facts as the result screen, nothing new: type, summary line, and the example products.
function pdfData(k) {
  const res = assess(k), t = res.type, pr = k === "face" ? E.assessPores(S.face.p) : null, rows = [];
  if (pr) rows.push(["مسام منطقة T", pr.complete ? pr.cls.ar : "ما جاوبت على أسئلة المسام"]);
  rows.push(["الحساسية", res.sens.ar]);
  if (isFace(k)) rows.push(["قابلية الحبوب", res.scores.acne == null ? "نحتاج معلومات أكثر" : lvl(res.scores.acne)]);
  if (k === "face") rows.push(["التصبغات", mark(res.scores.pigment)], ["الخطوط أثناء الراحة", mark(res.scores.lines)]);
  const P = window.NMA_PRODUCTS, groups = P ? (isFace(k) ? P.faceSuggestions(res, pr) : P.bodySuggestions(res)) : [];
  return {
    title: k === "body" ? "نتيجة تحليل بشرة الجسم" : "نتيجة تحليل بشرة الوجه", form: META[k].ar,
    date: new Intl.DateTimeFormat("ar-u-ca-gregory-nu-latn", { day: "numeric", month: "long", year: "numeric" }).format(new Date()),
    type: { ar: t.ar, en: t.en, x: t.x }, conf: res.confidence.ar, rows,
    groups: groups.map(g => ({ name: g.name, items: g.items.map(p => ({ b: p.b, n: p.n })) })),
    show: "ورِّ هذي الورقة لموظف خدمة العملاء، وهو يساعدك تختار المنتج المناسب.", disclaimer: DISCLAIMER
  };
}

/* The PDF is built as soon as the result shows (after its entrance animation), so the tap can hand it over instantly.
   Until it is ready the button says so and is disabled. */
const pdf = { k: null, file: null };
function preparePDF(k) {
  pdf.k = k; pdf.file = null;
  const b = document.querySelector("[data-act=pdf]");
  if (!b) return;
  if (!window.nmaResultPDF) { b.hidden = true; return; }
  const html = b.innerHTML; b.disabled = true; b.textContent = "جاري تجهيز ملف PDF…";
  setTimeout(async () => {
    try {
      const f = await window.nmaResultPDF.build(pdfData(k), "NMA-skin-result.pdf");
      if (pdf.k !== k) return;                      // the visitor already left this result
      pdf.file = f; b.disabled = false; b.innerHTML = html;
    } catch (err) { b.textContent = "ما قدرنا نجهّز الملف، صوّر الشاشة بدلاً منه"; }
  }, 900);
}

/* ---------------- face types section (home) ---------------- */
const BLOB = "M14 58 C18 26 58 10 96 16 C132 22 150 40 144 58 C138 78 96 84 60 78 C32 75 12 72 14 58Z";
const TYPES = [
  ["بشرة جافة", "Dry Skin", "تحتاج إلى الترطيب العميق ودعم حاجز البشرة.", ["إحساس شد بعد الغسيل", "تقشر أو خشونة", "تحتاج ترطيب أكثر من مرة"], `<path d="${BLOB}" fill="#fff8f4"/><path d="${BLOB}" fill="url(#pDry)" stroke="#9c3d63" stroke-dasharray="3 4"/>`],
  ["بشرة دهنية", "Oily Skin", "تحتاج إلى تنظيم إفراز الدهون واستخدام منتجات خفيفة.", ["لمعة بكل الوجه", "مسام واسعة", "حبوب متكررة"], `<path d="${BLOB}" fill="url(#gShine)"/><ellipse cx="62" cy="36" rx="22" ry="8" fill="#fff" opacity=".7"/>`],
  ["بشرة مختلطة", "Combination Skin", "تحتاج إلى عناية متوازنة حسب اختلاف مناطق الوجه.", ["لمعة في الجبهة والأنف", "خدود عادية أو جافة", "مسام واضحة حول الأنف"], `<clipPath id="cpCombo"><rect x="80" width="80" height="90"/></clipPath><path d="${BLOB}" fill="#fff8f4"/><path d="${BLOB}" fill="url(#pDry)"/><path d="${BLOB}" fill="url(#gShine)" clip-path="url(#cpCombo)"/><path d="M80 10 V84" stroke="#9c3d63" stroke-dasharray="2 4"/>`],
  ["بشرة عادية", "Normal Skin", "تحتاج إلى المحافظة على توازن البشرة وترطيبها.", ["لا لمعة زايدة ولا شد", "مسام متوسطة", "حبوب قليلة"], `<path d="${BLOB}" fill="#f1d3da"/><ellipse cx="66" cy="36" rx="26" ry="9" fill="#fff" opacity=".45"/>`]
];
$("#typeGrid").innerHTML = TYPES.map(([n, en, x, signs, sw]) => `<article class="card"><svg class="sw" viewBox="0 0 160 90" aria-hidden="true">${sw}</svg><h3>${n}</h3><span class="en" translate="no">${en}</span><p>${x}</p><ul>${signs.map(s => `<li>${s}</li>`).join("")}</ul></article>`).join("");

/* ---------------- routing ---------------- */
const VIEWS = ["home", "quick", "face", "body", "quick-result", "face-result", "body-result"];
/* Welcome screen, in-store only: two big choices, and a hand that taps each in turn so visitors see that the screen is touch. */
const HOME = LITE ? "start" : "home";   // where the screen rests, and where it returns after clearing
if (LITE) VIEWS.push("start");
const renderStart = () => `<section class="start" aria-labelledby="h-start">
  <h1 id="h-start" tabindex="-1">حدد نوع بشرتك</h1>
  <p>المس الوجه أو الجسم عشان تبدأ</p>
  <div class="picks">
    <a class="choice pick" href="#quick"><svg class="ico" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M25 13c-4 3.5-5.5 7.5-5 12 .2 2.6-1.6 5-3.6 8-.7 1.1-.1 2 1.7 2.2l.5 2.3c-1.3.7-1.3 1.7-.1 2.3-1 .8-.7 1.9.2 2.5-.6 3.4 1.1 5.5 4.8 5.3 2.9-.2 5.3-.8 7.5-1.7.4 4.1-.4 8-3 12.1"/><path d="M42.5 45c-.3 5 1.5 9.5 5.5 13"/><path stroke-width="1.8" d="M23.2 27.6c1.3 1.7 3.7 1.9 5.4.5M23.8 28.4l-.9 1.3M26.1 29.2v1.5"/><g fill="currentColor" stroke="none"><path d="M24 12.5C30 4 45 3.5 50.5 13c2.3 4 2.6 8.3 1.3 12.3C44.5 27.5 32 24.5 24 12.5Z"/><path d="M26.5 18.5c6.5 7.5 15.5 10.3 24 9.6-1.7 3.7-4.6 6.9-8 9.4 1 2.3 1.3 4.3 1.1 6.3-4.6-1.6-7.4-5-8.1-9.8-4.5-3.5-7.8-8.5-9-15.5Z"/><path d="M46.5 38.3c2.7-2.2 4.9-4.7 6.3-7.6 4.2.6 7.2 3.6 7.2 7.3 0 4.1-3.4 7.3-7.5 7.3-3.3 0-5.7-2.7-6-7Z"/></g></svg><b>الوجه</b></a>
    <a class="choice pick" href="#body">${nmaIcon("body")}<b>الجسم</b></a>
    <div class="hand" aria-hidden="true"><svg viewBox="0 0 72 84"><path d="M22 46V12a6 6 0 0 1 12 0v23a5.5 5.5 0 0 1 11 1.5 5.3 5.3 0 0 1 10.5 2.5A4.8 4.8 0 0 1 65 42v14c0 14-9 23-22 23h-4c-9 0-14-4-18-11L8.5 54c-3-5.5 3.5-10.5 8-6Z"/><path d="M34 35v9M45 37v8M55.5 40v6"/></svg></div>
  </div>
</section>`;
let current = null;
function route() {
  const h = (location.hash || "#" + HOME).slice(1);
  let v = VIEWS.includes(h) ? h : LITE && !["types", "tissue"].includes(h) ? HOME : "home";
  if (h === "camera" || h === "camera-result") { location.replace("#home"); return; }   // old camera links (camera removed)
  if (v.endsWith("-result")) { const k = v.split("-")[0]; if (!complete(k) || !S[k].done) { location.replace("#" + k); return; } }
  const view = $("#view"), first = current === null, prev = current;
  const paint = () => {
    document.documentElement.dataset.view = v;
    view.innerHTML = v === "start" ? renderStart() : v === "home" ? renderHome() : !v.endsWith("-result") ? renderQuiz(v) : renderResult(v.split("-")[0]);
    $("#homeMore").hidden = v !== "home";
    const sec = h === "tissue" ? "tissue" : v.split("-")[0].replace("quick", "face");
    document.querySelectorAll("[data-nav]").forEach(a => { const on = a.dataset.nav === sec; on ? a.setAttribute("aria-current", "page") : a.removeAttribute("aria-current"); });
    if (h === "tissue" || h === "types") document.getElementById(h).scrollIntoView();
    else if (!first) { window.scrollTo(0, 0); view.querySelector("h1")?.focus({ preventScroll: true }); }
    reveal();
    if (v.endsWith("-result")) preparePDF(v.split("-")[0]); else pdf.k = null;
  };
  current = v;
  // Page-to-page cross-fade (View Transitions API). Skipped on first paint, when jumping inside home, and for reduced motion.
  if (!first && prev !== v && document.startViewTransition && !RM.matches) document.startViewTransition(paint); else paint();
}
window.addEventListener("hashchange", route);

/* ---------------- motion helpers ---------------- */
const RM = matchMedia("(prefers-reduced-motion:reduce)");
// Scroll reveal: sections fade up once when they enter the screen. Without IntersectionObserver everything simply shows.
const io = "IntersectionObserver" in window ? new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add("seen"); io.unobserve(e.target); } }), { rootMargin: "0px 0px -8% 0px" }) : null;
function reveal() {
  if (!io || LITE) return;
  document.querySelectorAll(".shead,.grid4 .card,.tissue .wrap>div,.sug h2,.sug .sgroup,.endacts,footer .wrap").forEach(el => {
    if (el.classList.contains("rv-s")) return;
    el.classList.add("rv-s"); el.style.setProperty("--d", ([...el.parentNode.children].indexOf(el) % 4) * 0.09 + "s"); io.observe(el);
  });
}
// Ripple from the exact spot the answer was tapped
document.addEventListener("pointerdown", e => {
  const o = e.target.closest(".opt"); if (!o) return;
  const r = o.getBoundingClientRect();
  o.style.setProperty("--x", e.clientX - r.left + "px"); o.style.setProperty("--y", e.clientY - r.top + "px");
  o.classList.remove("rip"); void o.offsetWidth; o.classList.add("rip");
});

/* ---------------- events ---------------- */
const quizKey = () => FLOWS[current] ? current : null;
function finish(k) { S[k].done = true; save(); location.hash = `${k}-result`; }
document.addEventListener("change", e => {
  const k = quizKey(); if (!k || e.target.name !== "q") return;
  const st = stepInfo(k), v = +e.target.value;
  if (st.kind === "main") S[k].a[st.i] = v; else if (st.kind === "pore") S[k].p[st.i] = v; else S[k].o[st.i] = v;
  undo = null; save();
  $("#mapfig").innerHTML = mapBlock(k);
  const n = answeredAll(k), T = totalAll(k);
  if ($("#done")) $("#done").textContent = `جاوبت على ${n} من ${T}`;
  if ($("#barI")) { $("#barI").style.width = (n / T * 100) + "%"; $("#bar").setAttribute("aria-valuenow", n); }
  $("#err").textContent = ""; document.getElementById("undo")?.remove();
});
document.addEventListener("submit", e => {
  if (e.target.id !== "qform") return;
  e.preventDefault();
  const k = quizKey(), st = stepInfo(k), s = S[k];
  if (st.val == null) { $("#err").textContent = st.kind === "opt" ? "اختر إجابة أو اضغط تخطي." : "اختر إجابة عشان تكمل."; $("#qBox input")?.focus(); return; }
  if (isFace(k)) {
    s.c = nextStep(k);
    if (s.c >= FLOWS[k].length) {
      const miss = firstMissing(k);
      if (miss === -1) { s.c = FLOWS[k].length - 1; return finish(k); }
      s.c = miss; save(); refreshQuiz(k, true); $("#err").textContent = "فيه سؤال ما جاوبت عليه، جاوبه عشان تطلع النتيجة."; return;
    }
    dir = 1; save(); refreshQuiz(k, true); return;
  }
  if (k === "body" && st.kind === "opt" && st.i === E.BODY_OPT.length - 1) return finish(k);
  s.c++; dir = 1; save(); refreshQuiz(k, true);
});
document.addEventListener("click", async e => {
  const b = e.target.closest("[data-act]"); if (!b) return;
  const act = b.dataset.act, k = b.dataset.k || quizKey();
  if (act === "jump") { e.preventDefault(); document.getElementById(b.dataset.to)?.scrollIntoView({ behavior: LITE || RM.matches ? "auto" : "smooth" }); return; }
  if (act === "back") { const s = S[k]; if (s.c > 0) { s.c--; dir = -1; save(); refreshQuiz(k, true); } }
  else if (act === "skip") { const s = S[k], st = stepInfo(k); s.o[st.i] = undefined; if (st.i === E.BODY_OPT.length - 1) finish(k); else { s.c++; dir = 1; save(); refreshQuiz(k, true); } }
  else if (act === "gopores") { S.face.up = false; S.face.c = FLOWS.face.findIndex(([src]) => src === "p"); save(); location.hash = "face"; }
  else if (act === "upgrade") {
    if (S.face.done && complete("face")) { location.hash = "face-result"; return; }
    // carry the quick answers over, keep anything already answered in the detailed form
    FLOWS.quick.forEach(([src, i]) => { S.face[src][i] = S.quick[src][i]; });
    S.face.up = true; S.face.c = Math.max(0, firstMissing("face")); save(); location.hash = "face";
  }
  else if (act === "optyes") { S.body.c = OPT_START + 1; dir = 1; save(); refreshQuiz("body", true); }
  else if (act === "finish") {
    const miss = firstMissing("body");
    if (miss > -1) { S.body.c = miss; save(); refreshQuiz("body", true); $("#err").textContent = "فيه سؤال ما جاوبت عليه، جاوبه عشان تطلع النتيجة."; return; }
    finish("body");
  }
  else if (act === "restart") {
    undo = { k, prev: JSON.parse(JSON.stringify(S[k])) }; S[k] = fresh(k); save();
    if (location.hash === "#" + k) route(); else location.hash = k;
  }
  else if (act === "undo" && undo) { const u = undo; undo = null; S[u.k] = u.prev; save(); const to = u.prev.done && complete(u.k) ? `${u.k}-result` : u.k; if (location.hash === "#" + to) route(); else location.hash = to; }
  else if (act === "edit") { S[k].c = 0; if (isFace(k)) S[k].up = false; save(); }
  else if (act === "pdf") { if (pdf.file && pdf.k === k) window.nmaResultPDF.save(pdf.file); }   // nothing awaited before save: phones need the tap itself
  else if (act === "goopt") { S.body.c = OPT_START + 1 + (+b.dataset.i); save(); location.hash = "body"; }

});

/* ---------------- in-store screen (?lite): the device is shared, so never leave one customer's answers for the next ---------------- */
if (LITE) {
  // Seconds without a touch before clearing: 120, or the number in ?lite=60 (at least 30). The notice shows for the last WARN seconds.
  const IDLE = Math.max(30, +new URLSearchParams(location.search).get("lite") || 120), WARN = 15;
  let last = Date.now(), cleared = false;
  const note = document.createElement("div");
  note.className = "idle"; note.hidden = true; note.setAttribute("role", "status");
  note.innerHTML = `بنمسح إجاباتك ونبدأ من جديد. المس الشاشة لو تبي تكمّل. <b aria-hidden="true"></b>`; document.body.append(note);
  const wipe = () => { undo = null; dir = 0; S = { quick: fresh("quick"), face: fresh("face"), body: fresh("body") }; save(); setTheme("light"); window.nmaLang?.set("ar"); };   // the next visitor starts in Arabic (en.js)
  const clearAll = () => {
    cleared = true; note.hidden = true; wipe();
    if (location.hash === "#" + HOME || !location.hash) route(); else location.hash = HOME;
    window.scrollTo(0, 0);
  };
  document.addEventListener("click", e => { if (e.target.closest("[data-act=clear]")) clearAll(); });   // «خلصت، امسح إجاباتي» on the result screen
  const touched = () => { last = Date.now(); cleared = false; note.hidden = true; };
  ["pointerdown", "keydown", "wheel", "touchmove"].forEach(n => document.addEventListener(n, touched, { passive: true, capture: true }));
  $("#savedNote").textContent = "وإجاباتك تنمسح من الشاشة تلقائياً بعد ما تخلص.";   // the screen is not the visitor's own device
  wipe();                                     // the screen was restarted: start clean
  setInterval(() => {
    if (cleared) return;
    const left = Math.ceil(IDLE - (Date.now() - last) / 1000);
    if (left > 0) {
      const busy = !["start", "home"].includes(current) || ["quick", "face", "body"].some(k => S[k].a.length);
      if (left <= WARN && busy) { note.hidden = false; note.lastElementChild.textContent = left; }
      return;
    }
    clearAll();
  }, 1000);
}

route();
}
