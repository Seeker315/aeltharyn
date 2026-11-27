/* engrave.js — Gravur des Leywielder-Tabletts als Canvas-Streifen (Vertrag §8, Anhang B).
   ES-Modul ohne three-Abhängigkeit. Agent C.

   Streifen (ring, scale, radius):
     Canvas-x 0..w = Winkel 0..360° im Uhrzeigersinn ab 12 Uhr, x = 0 in der Mitte von Feld 0
     (Feld 0 umlaufend gezeichnet). Canvas-y 0 = Außenkante r1, y = h = Innenkante r0.
     w = min(maxW, nextPow2(2π·r1·pxPerTU)), h = max(64, nextPow2((r1−r0)·pxPerTU·2)).
   Jedes Element wird starr gezeichnet und exakt in Polarkoordinaten in den Streifen abgebildet
   (inverse Abbildung je Texel). Nach dem Aufwickeln auf den Ring hat es also bei jedem Radius
   seine richtige Form, wie heute im SVG.
   color : sRGB, Grundton transparent, Gravur in ihrem Ton (Alpha = Deckung).
   height: Graustufe, 0,5 = Oberfläche, dunkler = eingeschnitten, um 1 Texel weichgezeichnet. */

const FONT_FILES = [
  ['Ley Cinzel', 'cinzel-600.woff2', '600'],
  ['Ley Cinzel', 'cinzel-700.woff2', '700'],
  ['Ley Cormorant', 'cormorant-500.woff2', '500'],
  ['Ley Cormorant', 'cormorant-600.woff2', '600'],
  ['Ley Math', 'noto-sans-math.woff2', '400'],
  ['Ley Symbols2', 'noto-sans-symbols-2.woff2', '400'],
  ['Ley Music', 'noto-music.woff2', '400'],
  ['Ley Sans', 'noto-sans-700.woff2', '400'],        // fette Noto Sans für ˄ ˅, unter Gewicht 400 eingetragen (dünne bleibt als noto-sans.woff2 liegen)
  ['Ley Cormorant Num', 'cormorant-700-lnum.woff2', '700'], // Cormorant 700, Versalziffern fest in der cmap (Skalenzahlen)
];
// Welche Glyphe aus welcher Schrift kommt (per fonttools cmap geprüft). ˄˅ hat keine der drei Symbolschriften.
const GLYPH_SOURCE = {
  'Ley Math': '○◔◑◕●~‖↺⌣ψ⊔╲⇒—·<◇',
  'Ley Symbols2': '✦–',
  'Ley Music': '\u{1D110}',
  'Ley Sans': '˄˅',
};
const FALLBACK_GLYPH = '"Noto Sans Math","Noto Sans Symbols 2","Noto Music","Segoe UI Symbol","Cambria Math",serif';
const GLYPH_FAMILY = `"Ley Math","Ley Symbols2","Ley Music","Ley Sans",${FALLBACK_GLYPH}`;
const FAM = {
  cinzel: ['600', '"Ley Cinzel","Cinzel","Cormorant Garamond",serif'],
  'cinzel-700': ['700', '"Ley Cinzel","Cinzel","Cormorant Garamond",serif'],
  cormorant: ['600', '"Ley Cormorant","Cormorant Garamond",Georgia,serif'],
  'cormorant-500': ['500', '"Ley Cormorant","Cormorant Garamond",Georgia,serif'],
  num: ['700', '"Ley Cormorant Num","Ley Cormorant","Cormorant Garamond",Georgia,serif'],
  glyph: ['400', GLYPH_FAMILY],
};

// Töne (heutiges helles SVG)
const INK = {
  glyph: '#3a3150', label: '#6b6480', measure: '#4a3d6e', sealed: '#a39cb6',
  line: '#8d86a8', tick: '#6b6480', num: '#3a3150', goldLine: '#b08a2a', gold: '#94700f', moon: '#8d86a8',
};
// Schnitttiefe 0..1 (Höhe = 0,5 − 0,4·Tiefe)
const CUT = { glyph: 1, label: 0.8, sealed: 0.45, divider: 0.5, edge: 0.55, tick: 0.8, num: 0.9, mark: 0.9, markText: 0.8, moon: 0.7, outline: 0.4 };
const MIN_LINE_PX = 1.5;      // quer zur Linie in x (Streifenbreite bleibt)
const MIN_LINE_PY = 3;        // quer zur Linie in y: B halbiert ggf. die Streifenhöhe, danach bleiben 1,5 Texel

/* Anhang B */
const GLYPH_TU = { dens: 19, amt: 19, temp: 19, move: 16, form: 17, dur: 17 };
const GLYPH_BOLD = 0.03;   // Noto Sans Math gibt es nur in 400: Kontur von 0,03 em macht die Glyphen so kräftig wie im SVG
// Inschriften in Cinzel 700: bei 8,6 bis 9,5 TU wirkt 600 auf dem Bildschirm dünner als das SVG
const LABEL_FONT = 'cinzel-700';
const LABEL = (ring) => ring.measure ? { size: 9, ls: 0.12, ink: INK.measure }
  : ring.key === 'kind' ? { size: 9.5, ls: 0.12, ink: INK.label }
  : { size: 8.6, ls: 0.08, ink: INK.label };

/* ---------- Schriften ---------- */
let readyPromise = null;
const status = { loaded: false, fallback: false, missing: [], ms: 0 };

export function ready() {
  if (readyPromise) return readyPromise;
  readyPromise = (async () => {
    const t0 = performance.now();
    const base = new URL('../fonts/', import.meta.url);
    const faces = FONT_FILES.map(([fam, file, weight]) => {
      const f = new FontFace(fam, `url(${new URL(file, base).href}) format("woff2")`, { weight, style: 'normal', display: 'block' });
      document.fonts.add(f);
      return f;
    });
    let timer;
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('Zeitlimit 6 s')), 6000); });
    try {
      await Promise.race([Promise.all(faces.map(f => f.load())), timeout]);
      // zusätzlich document.fonts.load je Familie mit Probetext aus den echten Glyphen
      await Promise.race([Promise.all([
        document.fonts.load('600 20px "Ley Cinzel"', 'APPRENTICE · …'),
        document.fonts.load('700 20px "Ley Cinzel"', 'SHALL BE'),
        document.fonts.load('500 20px "Ley Cormorant"', 'Frostbolt'),
        document.fonts.load('600 20px "Ley Cormorant"', '1,000'),
        document.fonts.load('700 20px "Ley Cormorant Num"', '1,000 3'),
        ...Object.entries(GLYPH_SOURCE).map(([fam, txt]) => document.fonts.load(`400 20px "${fam}"`, txt)),
      ]), timeout]);
      status.loaded = true;
    } catch (e) {
      status.fallback = true;
      console.warn('[engrave] Schriften nicht vollständig geladen, weiter mit Rückfallschrift:', e && e.message);
    } finally { clearTimeout(timer); }
    status.missing = verifyGlyphs();
    if (status.missing.length) {
      status.fallback = true;
      console.warn('[engrave] Glyphen nicht aus der eigenen Schrift:', status.missing.join(' '));
    }
    status.ms = Math.round(performance.now() - t0);
    return status;
  })();
  return readyPromise;
}

// Glyphe kommt aus Familie F, wenn sie mit zwei verschiedenen Rückfallschriften gleich breit ist
// und von mindestens einer reinen Rückfallschrift abweicht.
function verifyGlyphs() {
  const c = document.createElement('canvas').getContext('2d'), miss = [];
  const wd = (font, t) => { c.font = font; return c.measureText(t).width; };
  const check = (fam, weight, chars) => {
    for (const ch of chars) {
      const a = wd(`${weight} 64px "${fam}",monospace`, ch), b = wd(`${weight} 64px "${fam}",serif`, ch);
      const m = wd(`${weight} 64px monospace`, ch), s = wd(`${weight} 64px serif`, ch);
      if (Math.abs(a - b) > 0.01 || (Math.abs(a - m) < 0.01 && Math.abs(b - s) < 0.01)) miss.push(`${ch}(${fam})`);
    }
  };
  for (const [fam, txt] of Object.entries(GLYPH_SOURCE)) check(fam, 400, [...txt]);
  check('Ley Cinzel', 600, 'AEGMQRSW1,·…'); check('Ley Cinzel', 700, 'SHALBEIT');
  check('Ley Cormorant', 600, 'Fgy1,03'); check('Ley Cormorant', 500, 'Fgy'); check('Ley Cormorant Num', 700, '0123456789,');
  return miss;
}

/* ---------- Hilfen ---------- */
const nextPow2 = (x) => { let p = 1; while (p < x) p *= 2; return p; };
const hex = (s) => [parseInt(s.slice(1, 3), 16) / 255, parseInt(s.slice(3, 5), 16) / 255, parseInt(s.slice(5, 7), 16) / 255];
const D2R = Math.PI / 180;
let scratch = null, measurer = null;
function measureCtx(font) {               // eigener Kontext zum Messen, nie vom Stempel verstellt
  if (!measurer) measurer = document.createElement('canvas').getContext('2d');
  measurer.font = font; measurer.textBaseline = 'middle'; measurer.textAlign = 'left';
  return measurer;
}
function scratchCtx(W, H) {
  if (!scratch) scratch = document.createElement('canvas');
  if (scratch.width < W || scratch.height < H) { scratch.width = Math.max(scratch.width, W); scratch.height = Math.max(scratch.height, H); }
  const ctx = scratch.getContext('2d', { willReadFrequently: true });
  ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, W, H);
  return ctx;
}
const fontStr = (key, sizePx) => { const [wt, fam] = FAM[key]; return `${wt} ${sizePx}px ${fam}`; };

/* ---------- Streifen-Zustand ---------- */
function makeStrip(r0, r1, pxPerTU, maxW) {
  const w = Math.min(maxW, nextPow2(2 * Math.PI * r1 * pxPerTU));
  const h = Math.max(64, nextPow2((r1 - r0) * pxPerTU * 2));
  const sy = h / (r1 - r0);                         // Texel je TU radial
  const sxMax = w / (2 * Math.PI * r0);              // Texel je TU tangential, am größten innen
  const n = w * h;
  return { r0, r1, w, h, sy, q: Math.max(sy, sxMax), R: new Float32Array(n), G: new Float32Array(n), B: new Float32Array(n), A: new Float32Array(n), D: new Float32Array(n) };
}
const sxAt = (S, r) => S.w / (2 * Math.PI * r);
const rowR = (S, y) => S.r1 - (y + 0.5) / S.sy;

function put(S, i, cov, rgb, alpha, cut) {
  if (cov <= 0) return;
  if (cov > 1) cov = 1;
  const a = cov * alpha;
  S.R[i] = rgb[0] * a + S.R[i] * (1 - a);
  S.G[i] = rgb[1] * a + S.G[i] * (1 - a);
  S.B[i] = rgb[2] * a + S.B[i] * (1 - a);
  S.A[i] = a + S.A[i] * (1 - a);
  const d = cov * cut; if (d > S.D[i]) S.D[i] = d;
}

// Starres Element (Zeichenfunktion in TU, Ursprung = Anker, y nach unten = nach innen) bei Winkel ang, Radius rc
function stamp(S, draw, ext, ang, rc, ink, cut, alpha = 1) {
  const q = S.q, pad = 3;
  const W = Math.ceil((ext.l + ext.r) * q) + 2 * pad, H = Math.ceil((ext.u + ext.d) * q) + 2 * pad;
  const ox = pad + ext.l * q, oy = pad + ext.u * q;
  const ctx = scratchCtx(W, H);
  ctx.setTransform(q, 0, 0, q, ox, oy);
  ctx.fillStyle = '#000'; ctx.strokeStyle = '#000';
  draw(ctx);
  const src = ctx.getImageData(0, 0, W, H).data;
  const rgb = hex(ink);
  const maxX = Math.max(ext.l, ext.r);
  const rTop = Math.min(S.r1, Math.hypot(maxX, rc + ext.u)), rBot = Math.max(S.r0, rc - ext.d);
  const yA = Math.max(0, Math.floor((S.r1 - rTop) * S.sy) - 1), yB = Math.min(S.h - 1, Math.ceil((S.r1 - rBot) * S.sy) + 1);
  if (yB < yA) return;
  const cx = ang / 360 * S.w, m = Math.max(1, Math.ceil(q / S.sy));
  // Spaltenbereich und Abtastpunkte je Spalte einmal (Winkel hängt nur von der Spalte ab)
  const rMin = Math.max(1e-3, rowR(S, yB));
  const dmax = Math.asin(Math.min(1, (maxX + 1) / rMin)) / D2R;
  const xA = Math.floor(cx - dmax / 360 * S.w) - 1, xB = Math.ceil(cx + dmax / 360 * S.w) + 1, cols = xB - xA + 1;
  const n = Math.max(1, Math.ceil(2 * Math.PI * rTop / S.w * q));            // Abtastungen tangential
  const SN = new Float32Array(cols * n), CS = new Float32Array(cols * n);
  for (let c = 0; c < cols; c++) for (let k = 0; k < n; k++) {
    const a = ((xA + c + (k + 0.5) / n) / S.w) * 360, d = ((((a - ang) % 360) + 540) % 360 - 180) * D2R;
    SN[c * n + k] = Math.sin(d); CS[c * n + k] = Math.cos(d);
  }
  const inv = 1 / (n * m);
  for (let y = yA; y <= yB; y++) {
    const row = y * S.w;
    for (let c = 0; c < cols; c++) {
      let acc = 0;
      for (let j = 0; j < m; j++) {
        const rr = S.r1 - (y + (j + 0.5) / m) / S.sy;
        for (let k = 0; k < n; k++) {
          const t = c * n + k;
          let X = ox + rr * SN[t] * q - 0.5, Y = oy - (rr * CS[t] - rc) * q - 0.5;
          if (X < -1 || Y < -1 || X >= W || Y >= H) continue;
          const x0 = Math.floor(X), y0 = Math.floor(Y), fx = X - x0, fy = Y - y0;
          const i00 = (y0 * W + x0) * 4 + 3;
          const ok0 = y0 >= 0, ok1 = y0 + 1 < H, okL = x0 >= 0, okR = x0 + 1 < W;
          const a00 = ok0 && okL ? src[i00] : 0, a10 = ok0 && okR ? src[i00 + 4] : 0;
          const a01 = ok1 && okL ? src[i00 + W * 4] : 0, a11 = ok1 && okR ? src[i00 + W * 4 + 4] : 0;
          acc += (a00 + (a10 - a00) * fx) * (1 - fy) + (a01 + (a11 - a01) * fx) * fy;
        }
      }
      const cov = acc * inv / 255;
      if (cov > 0.002) put(S, row + ((((xA + c) % S.w) + S.w) % S.w), cov, rgb, alpha, cut);
    }
  }
}

// Radialer Strich bei Winkel ang von rA bis rB, Breite in TU (mindestens 1,5 Texel)
function radialLine(S, ang, rA, rB, widthTU, ink, cut, alpha = 1) {
  const rgb = hex(ink), cx = ang / 360 * S.w;
  rA = Math.max(rA, S.r0); rB = Math.min(rB, S.r1);
  const yA = Math.floor((S.r1 - rB) * S.sy), yB = Math.ceil((S.r1 - rA) * S.sy) - 1;
  for (let y = Math.max(0, yA); y <= Math.min(S.h - 1, yB); y++) {
    const top = S.r1 - y / S.sy, bot = S.r1 - (y + 1) / S.sy;
    const vcov = Math.max(0, Math.min(top, rB) - Math.max(bot, rA)) * S.sy;
    const r = rowR(S, y), hw = Math.max(MIN_LINE_PX, widthTU * sxAt(S, r)) / 2;
    for (let px = Math.floor(cx - hw) - 1; px <= Math.ceil(cx + hw) + 1; px++) {
      const cov = Math.max(0, Math.min(px + 1, cx + hw) - Math.max(px, cx - hw));
      put(S, y * S.w + (((px % S.w) + S.w) % S.w), cov * vcov, rgb, alpha, cut);
    }
  }
}

// Bogen bei Radius r (Mitte der Linie) von a0 bis a1 (Grad), Breite in TU (mindestens 1,5 Texel)
function arcLine(S, r, a0, a1, widthTU, ink, cut, alpha = 1) {
  const rgb = hex(ink), hw = Math.max(MIN_LINE_PY, widthTU * S.sy) / 2 / S.sy;
  const yA = Math.floor((S.r1 - (r + hw)) * S.sy), yB = Math.ceil((S.r1 - (r - hw)) * S.sy) - 1;
  const xA = a0 / 360 * S.w, xB = a1 / 360 * S.w;
  for (let y = Math.max(0, yA); y <= Math.min(S.h - 1, yB); y++) {
    const top = S.r1 - y / S.sy, bot = S.r1 - (y + 1) / S.sy;
    const vcov = Math.max(0, Math.min(top, r + hw) - Math.max(bot, r - hw)) * S.sy;
    for (let px = Math.floor(xA); px < Math.ceil(xB); px++) {
      const hcov = Math.max(0, Math.min(px + 1, xB) - Math.max(px, xA));
      put(S, y * S.w + (((px % S.w) + S.w) % S.w), hcov * vcov, rgb, alpha, cut);
    }
  }
}

// Kanten innen am Rand des Streifens
function edges(S, inner = true, outer = true) {
  const wTU = 0.8, inset = Math.max(wTU, MIN_LINE_PY / S.sy) / 2;
  if (outer) arcLine(S, S.r1 - inset, 0, 360, wTU, INK.line, CUT.edge, 0.85);
  if (inner) arcLine(S, S.r0 + inset, 0, 360, wTU, INK.line, CUT.edge, 0.85);
}

// Text starr, waagrecht zentriert, Grundlinie 'middle' (wie dominant-baseline central), als Stempel
function textStamp(S, str, fontKey, sizeTU, ang, rc, ink, cut, { ls = 0, rot = 0, inkCenter = false, bold = 0 } = {}) {
  const ctx = measureCtx(fontStr(fontKey, 100));
  const k = sizeTU / 100, chars = [...str], lsPx = ls * 100;
  const mm = ctx.measureText(str), total = mm.width + lsPx * (chars.length - 1);
  const x0 = -total / 2;
  const l = Math.max(total / 2, -(x0 - mm.actualBoundingBoxLeft)) * k + 1, r = Math.max(total / 2, x0 + mm.actualBoundingBoxRight + lsPx * chars.length) * k + 1;
  // inkCenter: Tintenmitte statt Em-Mitte auf rc (˄ ˅ sitzen sonst weit über der Mitte)
  const dy = inkCenter ? (mm.actualBoundingBoxAscent - mm.actualBoundingBoxDescent) / 2 : 0;
  const u = Math.max(0, mm.actualBoundingBoxAscent - dy) * k + 1, d = Math.max(0, mm.actualBoundingBoxDescent + dy) * k + 1;
  const bw = bold * sizeTU;                                   // Kunstfett: Kontur um die Füllung, Breite in TU
  const big = Math.hypot(Math.max(l, r), Math.max(u, d)) + bw;
  const ext = rot ? { l: big, r: big, u: big, d: big } : { l: l + bw, r: r + bw, u: u + bw, d: d + bw };
  stamp(S, (c) => {
    if (rot) c.rotate(rot);
    c.scale(k, k); c.font = fontStr(fontKey, 100); c.textBaseline = 'middle'; c.textAlign = 'left';
    if (bw) { c.lineWidth = bold * 100; c.lineJoin = 'round'; c.strokeText(str, x0, dy); }
    if (!lsPx) { c.fillText(str, x0, dy); return; }
    // Zeichenabstand ohne ctx.letterSpacing: Lage aus Präfixbreiten (Unterschneidung bleibt)
    let pre = '';
    for (const ch of chars) { c.fillText(ch, x0 + c.measureText(pre).width + lsPx * [...pre].length, dy); pre += ch; }
  }, ext, ang, rc, ink, cut);
}

// Inschrift entlang des Bogens wie SVG textPath (startOffset 50 %): Grundlinie auf Radius lr, Oberkante außen
function arcText(S, str, fontKey, sizeTU, lsEm, lr, a0, a1, ink, cut) {
  const ctx = measureCtx(fontStr(fontKey, sizeTU * 50)); ctx.textBaseline = 'alphabetic';
  const k = 1 / 50, chars = [...str], ls = lsEm * sizeTU;
  const preW = []; let pre = '';
  for (let i = 0; i <= chars.length; i++) { preW.push(ctx.measureText(pre).width * k + ls * i); pre += chars[i] || ''; }
  const total = ctx.measureText(str).width * k + ls * chars.length;     // SVG zählt den Abstand auch nach dem letzten Zeichen
  const L = lr * (a1 - a0) * D2R, s0 = L / 2 - total / 2;
  let drawn = 0;
  chars.forEach((ch, i) => {
    if (ch === ' ') return;
    const adv = ctx.measureText(ch).width * k, s = s0 + preW[i] + adv / 2;
    if (s < 0 || s > L) return;                                         // wie SVG: Zeichen jenseits des Pfads entfallen
    const ang = a0 + s / lr / D2R;
    const m = ctx.measureText(ch);
    const ext = { l: adv / 2 + 1, r: adv / 2 + 1, u: Math.max(0, m.actualBoundingBoxAscent) * k + 1, d: Math.max(0, m.actualBoundingBoxDescent) * k + 1 };
    stamp(S, (c) => { c.font = fontStr(fontKey, sizeTU); c.textBaseline = 'alphabetic'; c.textAlign = 'center'; c.fillText(ch, 0, 0); }, ext, ang, lr, ink, cut);
    drawn++;
  });
  return drawn;
}

/* ---------- Ausgabe ---------- */
function blurDepth(S) {
  const { w, h } = S, D = S.D, T = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const o = y * w;
    for (let x = 0; x < w; x++) T[o + x] = (D[o + ((x - 1 + w) % w)] + 2 * D[o + x] + D[o + ((x + 1) % w)]) / 4;
  }
  for (let y = 0; y < h; y++) {
    const ya = Math.max(0, y - 1), yb = Math.min(h - 1, y + 1);
    for (let x = 0; x < w; x++) D[y * w + x] = (T[ya * w + x] + 2 * T[y * w + x] + T[yb * w + x]) / 4;
  }
}
function finish(S, extra = {}) {
  blurDepth(S);
  const { w, h } = S, n = w * h;
  const color = document.createElement('canvas'), height = document.createElement('canvas');
  color.width = height.width = w; color.height = height.height = h;
  const ci = new ImageData(w, h), hi = new ImageData(w, h), c = ci.data, g = hi.data;
  for (let i = 0; i < n; i++) {
    const a = S.A[i], j = i * 4;
    if (a > 0) { c[j] = S.R[i] / a * 255 + 0.5; c[j + 1] = S.G[i] / a * 255 + 0.5; c[j + 2] = S.B[i] / a * 255 + 0.5; c[j + 3] = a * 255 + 0.5; }
    const v = (0.5 - 0.4 * Math.min(1, S.D[i])) * 255 + 0.5;
    g[j] = g[j + 1] = g[j + 2] = v; g[j + 3] = 255;
  }
  color.getContext('2d').putImageData(ci, 0, 0);
  height.getContext('2d').putImageData(hi, 0, 0);
  return { color, height, w, h, ...extra };
}

/* ---------- Ringe ---------- */
export function ring(rg, { pxPerTU = 4, maxW = 4096 } = {}) {
  const { r0, r1 } = rg, n = rg.n || rg.items.length, step = 360 / n, wd = r1 - r0, mid = (r0 + r1) / 2;
  const S = makeStrip(r0, r1, pxPerTU, maxW);
  edges(S);
  const lab = LABEL(rg);
  rg.items.forEach((it, k) => {
    const a = k * step;
    if (n > 1) radialLine(S, a - step / 2, r0, r1, 0.8, INK.line, CUT.divider, 0.7);
    if (!rg.labelOnly && it.glyph) {
      // ˄ ˅ sind Modifikatorzeichen und nur halb so hoch wie die übrigen Glyphen (Tinte gemessen: 0,25 em
      // gegen 0,48 em in der heutigen Rückfallschrift); darum größer gesetzt.
      const size = (GLYPH_TU[rg.key] || 17) * (/^[˄˅]+$/.test(it.glyph) ? 1.9 : 1);
      textStamp(S, it.glyph, 'glyph', size, a, rg.thin ? mid : r0 + wd * 0.66, INK.glyph, CUT.glyph, { inkCenter: true, bold: /^[˄˅]+$/.test(it.glyph) ? 0 : GLYPH_BOLD });   // ˄ ˅ kommen schon aus der fetten Noto Sans
    }
    if (!rg.thin && it.short) {
      const lr = rg.labelOnly ? mid - 3 : r0 + wd * 0.2;
      arcText(S, it.short.toUpperCase(), LABEL_FONT, lab.size, lab.ls, lr, a - step / 2 + 2, a + step / 2 - 2,
        it.sealed ? INK.sealed : lab.ink, it.sealed ? CUT.sealed : CUT.label);
    }
  });
  return finish(S);
}

export function scale(sc, { pxPerTU = 4, maxW = 4096 } = {}) {
  const { r0, r1 } = sc, S = makeStrip(r0, r1, pxPerTU, maxW);
  edges(S);
  const marks = sc.marks || [];
  for (const t of sc.ticks) {
    radialLine(S, t.angle, r0 + 2, r0 + (t.major ? 10 : 6), t.major ? 2 : 1, INK.tick, CUT.tick);
  }
  // Marke Lehrling/Magister: goldener Strich über die Skalenbreite bis unter das Wort (das Wort bleibt frei lesbar)
  for (const m of marks) {
    radialLine(S, m.angle, r0 - 1, r1 - 12.5, 2.4, INK.goldLine, CUT.mark);
    textStamp(S, m.label.toUpperCase(), LABEL_FONT, 9.5, m.angle, r1 - 7, INK.gold, CUT.markText, { ls: 0.08 });
  }
  // Zahlen: Cormorant 700 mit Versalziffern, 15 TU (Ziffernhöhe gemessen 9,5 TU), Mitte bei r0 + 20.
  // Fällt eine Zahl auf eine Marke (30 = Lehrling), rückt sie neben den Strich und etwas nach innen,
  // damit weder der Strich sie überdeckt noch sie das Wort berührt.
  for (const t of sc.ticks) {
    if (!(t.major && t.label)) continue;
    let ang = t.angle, rr = r0 + 20;
    const half = measureCtx(fontStr('num', 15)).measureText(t.label).width / 2;   // 15 px = 15 TU
    const hit = marks.find(m => Math.abs(m.angle - t.angle) * D2R * rr < half + 3);
    if (hit) { rr = r0 + 16; ang = hit.angle + (half + 3.2) / rr / D2R; }
    textStamp(S, t.label, 'num', 15, ang, rr, INK.num, CUT.num, { inkCenter: true });
  }
  const moon = new Path2D('M-7,-2 A8,8 0 0 0 7,-2 A6,6 0 0 1 -7,-2 Z');
  for (const a of [170, 190]) stamp(S, (c) => { c.rotate(Math.PI); c.fill(moon); }, { l: 9, r: 9, u: 9, d: 9 }, a, r0 + 22, INK.moon, CUT.moon, 0.85);
  return finish(S);
}

export function radius(center, { pxPerTU = 4, maxW = 4096 } = {}) {
  const r0 = center.r0 ?? 56, r1 = center.r1 ?? 74, mid = (r0 + r1) / 2, S = makeStrip(r0, r1, pxPerTU, maxW);
  arcLine(S, r1 - 0.5, 0, 360, 1, INK.line, CUT.edge, 0.85);           // .tradb: Umriss außen
  const opts = center.options || [1, 2, 3, 4].map(v => ({ v, label: `${v * 4} paces` }));
  opts.forEach((o, i) => {
    const a0 = i * 90 - 45 + 3, a1 = i * 90 + 45 - 3, inset = Math.max(0.6, MIN_LINE_PY / S.sy) / 2 + 0.6;
    radialLine(S, a0, r0, r1, 0.6, INK.line, CUT.outline, 0.8);
    radialLine(S, a1, r0, r1, 0.6, INK.line, CUT.outline, 0.8);
    arcLine(S, r0 + inset, a0, a1, 0.6, INK.line, CUT.outline, 0.8);
    arcLine(S, r1 - inset - 1, a0, a1, 0.6, INK.line, CUT.outline, 0.8);
    if (center.area) arcText(S, o.label, LABEL_FONT, 9.5, 0.08, mid - 3, a0 + 4, a1 - 4, INK.glyph, CUT.label);
  });
  return finish(S);
}

/* ---------- Flache Inschrift ----------
   font: Vorgabe 'name' | 'force' | 'center' | 'side' oder Schriftschlüssel 'cinzel' | 'cinzel-700' | 'cormorant' | 'cormorant-500'.
   Weitere Wahl: letterSpacing (em), upper, ink, arcR (TU: Mittellinie der Schrift auf einem Bogen, Mittelpunkt unterhalb).
   Rückgabe zusätzlich: tuW, tuH (Ausdehnung der Textur in TU; der Text sitzt in der Mitte), pxPerTUTex. */
const PRESET = {
  name: { font: 'cormorant', sizeTU: 24, letterSpacing: 0.03, ink: INK.glyph },
  force: { font: 'cormorant', sizeTU: 24, letterSpacing: 0.03, ink: INK.gold },
  center: { font: 'cinzel-700', sizeTU: 9.5, letterSpacing: 0.08, upper: true, ink: '#e0d6ff' },
  side: { font: 'cinzel-700', sizeTU: 10.5, letterSpacing: 0.16, ink: INK.sealed, arcR: 290 },
};
export function text(str, opt = {}) {
  const p = { ...(PRESET[opt.font] || {}), ...opt };
  if (PRESET[opt.font]) p.font = PRESET[opt.font].font;
  const fontKey = FAM[p.font] ? p.font : 'cinzel', sizeTU = p.sizeTU ?? 24, pxPerTU = p.pxPerTU ?? 4;
  const s = pxPerTU, ls = (p.letterSpacing ?? 0) * sizeTU, ink = p.ink || INK.glyph;
  const t = p.upper ? str.toUpperCase() : str, chars = [...t];
  const m = measureCtx(fontStr(fontKey, sizeTU));
  const preW = []; let pre = '';
  for (let i = 0; i <= chars.length; i++) { preW.push(m.measureText(pre).width + ls * i); pre += chars[i] || ''; }
  const total = m.measureText(t).width + ls * Math.max(0, chars.length - 1);
  const bow = p.arcR ? p.arcR * (1 - Math.cos(total / 2 / p.arcR)) : 0;
  const tuW = total + sizeTU, tuH = sizeTU * 1.6 + bow;
  const w = nextPow2(tuW * s), h = nextPow2(tuH * s);
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const draw = (cv, style) => {
    const c = cv.getContext('2d');
    c.setTransform(s, 0, 0, s, w / 2, h / 2);
    c.font = fontStr(fontKey, sizeTU); c.textBaseline = 'middle'; c.textAlign = 'center'; c.fillStyle = style;
    chars.forEach((ch, i) => {
      const adv = m.measureText(ch).width, x = -total / 2 + preW[i] + adv / 2;
      if (!p.arcR) { c.fillText(ch, x, 0); return; }
      const th = x / p.arcR;                        // Bogen um (0, arcR) unterhalb, Mittellinie durch (0, 0)
      c.save(); c.translate(p.arcR * Math.sin(th), p.arcR - p.arcR * Math.cos(th)); c.rotate(th); c.fillText(ch, 0, 0); c.restore();
    });
  };
  const color = make(); draw(color, ink);
  // Höhe: Deckung als Tiefe, weichgezeichnet
  const tmp = make(); draw(tmp, '#000');
  const src = tmp.getContext('2d').getImageData(0, 0, w, h).data;
  const S = { w, h, D: new Float32Array(w * h) };
  for (let i = 0; i < w * h; i++) S.D[i] = src[i * 4 + 3] / 255 * CUT.label;
  blurDepthClamp(S);
  const height = make(), hi = new ImageData(w, h);
  for (let i = 0; i < w * h; i++) { const v = (0.5 - 0.4 * S.D[i]) * 255 + 0.5; hi.data[i * 4] = hi.data[i * 4 + 1] = hi.data[i * 4 + 2] = v; hi.data[i * 4 + 3] = 255; }
  height.getContext('2d').putImageData(hi, 0, 0);
  return { color, height, w, h, tuW: w / s, tuH: h / s, pxPerTUTex: s };
}
function blurDepthClamp(S) {
  const { w, h } = S, D = S.D, T = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * w; T[o + x] = (D[o + Math.max(0, x - 1)] + 2 * D[o + x] + D[o + Math.min(w - 1, x + 1)]) / 4; }
  for (let y = 0; y < h; y++) { const ya = Math.max(0, y - 1), yb = Math.min(h - 1, y + 1); for (let x = 0; x < w; x++) D[y * w + x] = (T[ya * w + x] + 2 * T[y * w + x] + T[yb * w + x]) / 4; }
}
