// Compare the short form (current engine.js) with the original full form (tools/engine-v1.js) on simulated customers.
// Usage (from the project root): node tools/sim.js tools/engine-v1.js engine.js [consistency=0.8] [n=20000]
const path = require("path");
const V1 = require(path.resolve(process.argv[2]));
const V2 =require(path.resolve(process.argv[3]));   // v3: also scores its quick form
const P_TRUE = +(process.argv[4] || 0.8);
const N = +(process.argv[5] || 20000);

let seed = 12345;
const rnd = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
const pick = arr => arr[Math.floor(rnd() * arr.length)];

const TYPES = ["dry", "oily", "combo", "normal"];          // option index 0..3 in most type questions
const PORES = ["prominent", "moderate", "small"];

// The option a customer of this persona would pick if they answer "truthfully"
function truthful(id, P) {
  const t = TYPES.indexOf(P.type);
  switch (id) {
    case "f1": case "f2": case "f3": case "f4": case "f6": case "f8": return t;
    case "f5": return P.acne === "high" ? 1 : P.acne === "tzone" ? 2 : P.acne === "some" ? 3 : 0;
    case "f7": case "f9": return P.sens ? 0 : 1;
    // added in v3
    case "c1": return 1;
    case "s1": return 1;                                            // most sensitive people are undiagnosed
    case "s2": return P.acne === "none" ? 3 : P.sens ? 1 : 0;
    case "l1": case "g1": return 2;
    case "p1": return PORES.indexOf(P.pores);                       // 0 clear,1 small,2 barely
    case "p2": return { prominent: 0, moderate: 2, small: 3 }[P.pores];
    case "p3": return { prominent: 0, moderate: pick([0, 1, 2]), small: 2 }[P.pores];
    case "p4": return P.type === "oily" || P.type === "combo" ? (P.pores === "small" ? 1 : 0) : 2;
    case "p5": return { prominent: 0, moderate: 1, small: 2 }[P.pores];
    case "p6": return P.type === "dry" ? 3 : P.type === "normal" ? 2 : P.pores === "small" ? 1 : 0;
  }
}
function answer(q, P) {
  const real = q.o.map((o, i) => i).filter(i => !q.o[i].unknown);
  const unk = q.o.findIndex(o => o.unknown);
  if (unk > -1 && rnd() < 0.05) return unk;
  const t = truthful(q.id, P);
  if (rnd() < P_TRUE) return t;
  return pick(real.filter(i => i !== t));
}
const typeKey = r => r.type.key === "mixed" ? "mixed" : r.type.key;
const agree = { type: 0, typeStrict: 0, pores: 0, sens: 0, acne: 0 };
const correct = { v1: { type: 0, pores: 0 }, v2: { type: 0, pores: 0 } };
const uncertain = { v1: 0, v2: 0 }, poreInsuff = { v1: 0, v2: 0 };
const conf = { v1: 0, v2: 0 };
const quick = { type: 0, mixed: 0, uncertain: 0, detailedMixed: 0 }, sensOK = { v1: 0, v2: 0, quick: 0 };
const sensRate = { sensitive: 0, hit1: 0, hit2: 0, false1: 0, false2: 0 };
const typeOK = (r, P) => r.type.key === P.type || (r.type.key === "mixed" && (r.type.a === P.type || r.type.b === P.type));

for (let n = 0; n < N; n++) {
  const P = { type: pick(TYPES), pores: pick(PORES), sens: rnd() < 0.3, acne: pick(["none", "some", "tzone", "high"]) };
  const ans = {};                                  // one answer per question id, shared by both forms
  [...V1.FACE_Q, ...V1.PORE_Q].forEach(q => { ans[q.id] = answer(q, P); });
  const a1 = V1.FACE_Q.map(q => ans[q.id]), p1 = V1.PORE_Q.map(q => ans[q.id]);
  V2.FACE_Q.forEach(q => {                         // options were added to f7/f9, so "don't know" moved
    const old = V1.FACE_Q.find(x => x.id === q.id);
    if (!old) ans[q.id] = q.id === "s1" ? truthful("s1", P) : answer(q, P);   // a diagnosis is a fact, not a guess
    else if (old.o[ans[q.id]].unknown) ans[q.id] = q.o.findIndex(o => o.unknown);
  });
  const a2 = V2.FACE_Q.map(q => ans[q.id]), p2 = V2.PORE_Q.map(q => ans[q.id]);
  const r1 = V1.assessFace(a1), r2 = V2.assessFace(a2), q1 = V1.assessPores(p1), q2 = V2.assessPores(p2);
  const rq = V2.assessQuick(a2, p2);
  if (typeOK(rq, P)) quick.type++;
  if (rq.type.key === "mixed") quick.mixed++;
  if (rq.type.key === "uncertain") quick.uncertain++;
  if (r2.type.key === "mixed") quick.detailedMixed++;
  if (r1.sens.flag === P.sens) sensOK.v1++;
  if (r2.sens.flag === P.sens) sensOK.v2++;
  if (P.sens) { sensRate.sensitive++; if (r1.sens.flag) sensRate.hit1++; if (r2.sens.flag) sensRate.hit2++; }
  else { if (r1.sens.flag) sensRate.false1++; if (r2.sens.flag) sensRate.false2++; }
  if ((rq.sens.level === "single") === P.sens) sensOK.quick++;
  if (typeKey(r1) === typeKey(r2) && (r1.type.key !== "mixed" || (r1.type.a === r2.type.a && r1.type.b === r2.type.b))) agree.typeStrict++;
  if (typeKey(r1) === typeKey(r2) || typeOK(r2, { type: r1.type.key }) || typeOK(r1, { type: r2.type.key })) agree.type++;
  if (q1.key === q2.key) agree.pores++;
  if (r1.sens.flag === r2.sens.flag) agree.sens++;
  if (r1.scores.acne != null && r2.scores.acne != null && V1.LEVEL(r1.scores.acne) === V1.LEVEL(r2.scores.acne)) agree.acne++;
  if (typeOK(r1, P)) correct.v1.type++;
  if (typeOK(r2, P)) correct.v2.type++;
  if (q1.key === P.pores) correct.v1.pores++;
  if (q2.key === P.pores) correct.v2.pores++;
  if (r1.type.key === "uncertain") uncertain.v1++;
  if (r2.type.key === "uncertain") uncertain.v2++;
  if (q1.key === "insufficient") poreInsuff.v1++;
  if (q2.key === "insufficient") poreInsuff.v2++;
  conf.v1 += r1.confidence.pct; conf.v2 += r2.confidence.pct;
}
const pc = x => (100 * x / N).toFixed(1) + "%";
console.log(JSON.stringify({
  consistency: P_TRUE, n: N,
  short_vs_full_same_result: { skinType: pc(agree.type), skinTypeExact: pc(agree.typeStrict), pores: pc(agree.pores), sensitivityFlag: pc(agree.sens), acneLevel: pc(agree.acne) },
  matches_simulated_truth: { full: { skinType: pc(correct.v1.type), pores: pc(correct.v1.pores) }, short: { skinType: pc(correct.v2.type), pores: pc(correct.v2.pores) } },
  quick_form: { skinType: pc(quick.type), mixed: pc(quick.mixed), uncertain: pc(quick.uncertain), detailedMixed: pc(quick.detailedMixed) },
  sensitivity_matches_truth: { full_v1: pc(sensOK.v1), detailed: pc(sensOK.v2), quick_hint: pc(sensOK.quick) },
  sensitivity_flagged: {
    truly_sensitive: { full_v1: (100 * sensRate.hit1 / sensRate.sensitive).toFixed(1) + "%", detailed: (100 * sensRate.hit2 / sensRate.sensitive).toFixed(1) + "%" },
    not_sensitive: { full_v1: (100 * sensRate.false1 / (N - sensRate.sensitive)).toFixed(1) + "%", detailed: (100 * sensRate.false2 / (N - sensRate.sensitive)).toFixed(1) + "%" }
  },
  uncertain_type: { full: pc(uncertain.v1), short: pc(uncertain.v2) },
  pores_insufficient: { full: pc(poreInsuff.v1), short: pc(poreInsuff.v2) },
  avg_confidence: { full: (conf.v1 / N).toFixed(1), short: (conf.v2 / N).toFixed(1) }
}, null, 1));
