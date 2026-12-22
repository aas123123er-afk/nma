/* NMA — one-page PDF of the result, made entirely on the visitor's phone.
   Why no PDF library: they mis-shape Arabic (letters come out disconnected and reversed).
   So the page is drawn on a <canvas> (the browser shapes Arabic correctly), saved as a JPEG,
   and wrapped in a minimal hand-written PDF. Nothing is uploaded; no third-party request.

   window.nmaResultPDF(d) → Promise. d = {
     title, form, date,                       strings
     type: { ar, en, x }, conf,               skin type + confidence word
     rows: [[label, value], …],               summary tiles (pores, sensitivity, acne…)
     groups: [{ name, items: [{ b, n }] }],    example products (products.js)
     disclaimer, show                          footer lines
   } */
(function () {
"use strict";
const W = 1240, H = 1754, M = 80, R = W - M, CW = W - 2 * M;       // A4 at 150 dpi
const C = { ink: "#3b1830", mute: "#7a5566", rose: "#ab3560", plum: "#8e2a55", pink: "#f8dce4", soft: "#fdf0f4", line: "#f2d6de" };
const KUFI = '"Noto Kufi Arabic","IBM Plex Sans Arabic",sans-serif', PLEX = '"IBM Plex Sans Arabic",sans-serif';

function rr(ctx, x, y, w, h, r) {
  ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
/* Split text into lines no wider than maxW (word by word; Arabic stays shaped inside each word). */
function wrap(ctx, text, maxW, maxLines) {
  const words = String(text).split(/\s+/), out = [];
  let line = "";
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width <= maxW || !line) line = t; else { out.push(line); line = w; }
  }
  if (line) out.push(line);
  if (maxLines && out.length > maxLines) { out.length = maxLines; out[maxLines - 1] += "…"; }
  return out;
}
function text(ctx, s, x, y, font, color, align) {
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = align || "right";
  // English-only text (product names) is laid out left-to-right, so a trailing "+" stays where it belongs
  ctx.direction = /[\u0600-\u06FF]/.test(s) ? "rtl" : "ltr"; ctx.fillText(s, x, y); ctx.direction = "rtl";
}
function para(ctx, s, x, y, maxW, font, color, lh, maxLines, align) {
  ctx.font = font; const ls = wrap(ctx, s, maxW, maxLines);
  ls.forEach((l, i) => text(ctx, l, x, y + i * lh, font, color, align));
  return ls.length * lh;
}
/* Largest font size (down to min) at which s fits on one line of width w. */
function fit(ctx, s, w, weight, family, max, min) {
  let px = max; ctx.font = `${weight} ${px}px ${family}`;
  while (px > min && ctx.measureText(s).width > w) { px -= 2; ctx.font = `${weight} ${px}px ${family}`; }
  return px;
}

async function logo() {
  // The SVG has only a viewBox; give it a size so every browser can draw it on a canvas.
  const svg = (await (await fetch("nma-logo.svg")).text()).replace("<svg ", '<svg width="826" height="308" ');
  const url = URL.createObjectURL(new Blob([svg], { type: "image/svg+xml" }));
  try { const img = new Image(); img.src = url; await img.decode(); return img; } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}

async function draw(d) {
  await Promise.all(['700 40px "Noto Kufi Arabic"', '500 40px "Noto Kufi Arabic"', '400 20px "IBM Plex Sans Arabic"', '600 20px "IBM Plex Sans Arabic"']
    .flatMap(f => [document.fonts.load(f, "نوع البشرة"), document.fonts.load(f, "Skin")])).catch(() => {});
  const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
  const ctx = cv.getContext("2d");
  ctx.direction = "rtl"; ctx.textBaseline = "alphabetic";
  ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);

  /* header: soft pink wash with two quiet circles */
  let g = ctx.createLinearGradient(0, 0, 0, 330); g.addColorStop(0, C.soft); g.addColorStop(1, "#fff");
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, 330);
  ctx.fillStyle = "rgba(248,220,228,.7)"; ctx.beginPath(); ctx.arc(120, 40, 170, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(248,220,228,.45)"; ctx.beginPath(); ctx.arc(330, -60, 120, 0, 7); ctx.fill();
  try { const img = await logo(); ctx.drawImage(img, R - 236, 64, 236, 88); } catch (e) { text(ctx, "NMA", R, 130, `700 64px ${KUFI}`, C.plum); }
  text(ctx, d.date, M, 102, `500 24px ${PLEX}`, C.mute, "left");
  text(ctx, "تحليل البشرة", M, 138, `600 24px ${PLEX}`, C.rose, "left");
  text(ctx, d.title, R, 244, `700 52px ${KUFI}`, C.ink);
  text(ctx, d.form, R, 292, `500 26px ${PLEX}`, C.mute);

  /* hero card: the skin type */
  let y = 322;
  const hh = 250;
  g = ctx.createLinearGradient(M, y, R, y + hh); g.addColorStop(0, "#c2436f"); g.addColorStop(1, C.plum);
  ctx.save(); rr(ctx, M, y, CW, hh, 40); ctx.fillStyle = g; ctx.fill(); ctx.clip();
  ctx.fillStyle = "rgba(255,255,255,.10)"; ctx.beginPath(); ctx.arc(M + 120, y + hh, 190, 0, 7); ctx.fill();
  ctx.fillStyle = "rgba(255,255,255,.08)"; ctx.beginPath(); ctx.arc(M + 300, y - 30, 100, 0, 7); ctx.fill();
  ctx.restore();
  text(ctx, "نوع البشرة", R - 50, y + 60, `500 24px ${PLEX}`, "rgba(255,255,255,.85)");
  const tp = fit(ctx, d.type.ar, CW - 100, 700, KUFI, 72, 40);
  text(ctx, d.type.ar, R - 50, y + 76 + tp, `700 ${tp}px ${KUFI}`, "#fff");
  text(ctx, d.type.en, R - 50, y + 126 + tp, `500 24px ${PLEX}`, "rgba(255,255,255,.85)");
  /* confidence pill, bottom left of the card */
  ctx.font = `600 22px ${PLEX}`;
  const pill = "ثقة النتيجة: " + d.conf, pw = ctx.measureText(pill).width + 40;
  rr(ctx, M + 40, y + hh - 74, pw, 46, 23); ctx.fillStyle = "#fff"; ctx.fill();
  text(ctx, pill, M + 40 + pw - 20, y + hh - 43, `600 22px ${PLEX}`, C.rose);

  /* summary tiles: one row (up to 5) */
  y += hh + 22;
  const n = d.rows.length, cols = Math.min(n, 5), gap = 16, tw = (CW - (cols - 1) * gap) / cols, th = 128;
  d.rows.forEach(([lab, val], i) => {
    const c = i % cols, r = Math.floor(i / cols), x = R - (c + 1) * tw - c * gap, ty = y + r * (th + gap);
    rr(ctx, x, ty, tw, th, 26); ctx.fillStyle = C.soft; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
    text(ctx, lab, x + tw - 22, ty + 40, `500 20px ${PLEX}`, C.mute);
    const vp = fit(ctx, val, tw - 44, 700, KUFI, 28, 20);
    para(ctx, val, x + tw - 22, ty + 82, tw - 44, `700 ${vp}px ${KUFI}`, C.ink, vp * 1.4, 2);
  });
  y += Math.ceil(n / cols) * (th + gap) + 4;

  /* short description of the type */
  if (d.type.x) y += para(ctx, d.type.x, R, y + 28, CW, `400 23px ${PLEX}`, C.mute, 38, 2) + 12;

  /* example products: 2 or 3 columns, fewer products per group when there are many groups, so every category fits */
  const footTop = H - 190, G = d.groups;
  if (G.length) {
    text(ctx, "اقتراحات تناسبك", R, y + 40, `700 32px ${KUFI}`, C.ink);
    text(ctx, "أمثلة توضيحية فقط، والموظف يساعدك تختار الأنسب لك.", R, y + 76, `400 20px ${PLEX}`, C.mute);
    y += 96;
    const gc = G.length > 6 ? 3 : 2, per = G.length <= 3 ? 3 : G.length <= 6 ? 2 : 1, gg = 18;
    const gw = (CW - (gc - 1) * gg) / gc, col = Array(gc).fill(y);
    for (const grp of G) {
      const ci = col.indexOf(Math.min(...col));
      ctx.font = `600 22px ${PLEX}`;
      let blocks, h;
      for (let k = Math.min(per, grp.items.length); k >= 1; k--) {       // fewer products if the column is nearly full
        blocks = grp.items.slice(0, k).map(p => ({ b: p.b, lines: wrap(ctx, p.n, gw - 40, 2) }));
        h = 64 + blocks.reduce((s, b) => s + 26 + b.lines.length * 30, 0) + (blocks.length - 1) * 10 + 10;
        if (col[ci] + h <= footTop - 16) break;
      }
      if (col[ci] + h > footTop - 16) continue;                            // no room at all: leave this group out
      const x = R - (ci + 1) * gw - ci * gg, gy = col[ci];
      rr(ctx, x, gy, gw, h, 24); ctx.fillStyle = "#fff"; ctx.fill(); ctx.strokeStyle = C.line; ctx.lineWidth = 2; ctx.stroke();
      text(ctx, grp.name, x + gw - 20, gy + 44, `700 22px ${KUFI}`, C.rose);   // category name as plain text (no pill), same as the result screen
      let iy = gy + 64;
      blocks.forEach((b, j) => {
        if (j) { ctx.fillStyle = C.line; ctx.fillRect(x + 20, iy + 2, gw - 40, 2); iy += 10; }
        text(ctx, b.b, x + gw - 20, iy + 20, `400 18px ${PLEX}`, C.mute); iy += 26;
        b.lines.forEach(l => { text(ctx, l, x + gw - 20, iy + 23, `600 22px ${PLEX}`, C.ink); iy += 30; });
      });
      col[ci] += h + 14;
    }
  }

  /* footer */
  ctx.fillStyle = C.line; ctx.fillRect(M, footTop, CW, 2);
  rr(ctx, M, footTop + 24, CW, 62, 31); ctx.fillStyle = C.soft; ctx.fill();
  text(ctx, d.show, W / 2, footTop + 64, `700 23px ${KUFI}`, C.rose, "center");
  para(ctx, d.disclaimer, W / 2, footTop + 128, CW - 40, `400 20px ${PLEX}`, C.mute, 30, 2, "center");
  return cv;
}

/* Minimal PDF: one A4 page holding one JPEG. Offsets are counted in bytes for the xref table. */
function pdfFromJpeg(jpg, w, h) {
  const enc = new TextEncoder(), parts = [], offs = [];
  let len = 0;
  const add = p => { const b = typeof p === "string" ? enc.encode(p) : p; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; add(`${n} 0 obj\n${body}\nendobj\n`); };
  const PW = 595.28, PH = 841.89, content = `q ${PW} 0 0 ${PH} 0 0 cm /Im0 Do Q`;
  add("%PDF-1.4\n%\xE2\xE3\xCF\xD3\n");
  obj(1, "<< /Type /Catalog /Pages 2 0 R >>");
  obj(2, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>");
  obj(3, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PW} ${PH}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`);
  offs[4] = len;
  add(`4 0 obj\n<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${jpg.length} >>\nstream\n`);
  add(jpg); add("\nendstream\nendobj\n");
  obj(5, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
  obj(6, "<< /Title (NMA Skin Result) /Producer (NMA) >>");
  const x = len;
  add(`xref\n0 7\n0000000000 65535 f \n${offs.slice(1).map(o => String(o).padStart(10, "0") + " 00000 n \n").join("")}trailer\n<< /Size 7 /Root 1 0 R /Info 6 0 R >>\nstartxref\n${x}\n%%EOF`);
  return new Blob(parts, { type: "application/pdf" });
}

/* Two steps, on purpose. Phones (iPhone above all) only allow a download or the share sheet
   *during* the tap. Building the PDF takes about a second, so it is built beforehand (build),
   and the tap only hands over the ready file (save), with nothing awaited in between. */
const IOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
async function build(d, fileName) {
  const cv = await draw(d);
  const jpg = new Uint8Array(await (await new Promise((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error("toBlob")), "image/jpeg", 0.9))).arrayBuffer());
  const blob = pdfFromJpeg(jpg, W, H);
  try { return new File([blob], fileName, { type: "application/pdf" }); } catch (e) { blob.name = fileName; return blob; }   // very old Safari: no File constructor
}
function download(file) {
  const url = URL.createObjectURL(file), a = document.createElement("a");
  a.href = url; a.download = file.name; a.rel = "noopener";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
/* Call straight from the click handler. iPhone/iPad: share sheet («حفظ في الملفات», WhatsApp…). Others: normal download. */
function save(file) {
  if (IOS && navigator.canShare && navigator.canShare({ files: [file] })) {
    navigator.share({ files: [file], title: "نتيجة تحليل البشرة" }).catch(err => { if (err && err.name !== "AbortError") download(file); });
    return;
  }
  download(file);
}
window.nmaResultPDF = { build, save, draw };   // draw: for checking the layout in the browser console
})();
