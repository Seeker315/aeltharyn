// three-Renderer des Leywielder-Tabletts (Agent B). Vertrag: 3d/CONTRACT.md (v2).
// ES-Modul. Trägt LeyRenderers.three ein und feuert 'ley-three-ready'.
// Lädt engrave.js (C), materials.js (D), ../assets/tablett.glb und ../assets/tab_ringprofil.json (E),
// wenn vorhanden; sonst eingebaute Rückfälle (graue Ringe, Standardmaterialien, einfache Geometrie).
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const TU = 1 / 19;                 // 1 TU = 1/19 cm (Vertrag 2)
const DEG = Math.PI / 180;
// Phase 2 (Orchestrator): Material-Variante per Adresse, z. B. ?v=b&veins=strong&marble=cc0 (Vorgabe: a, mid, proc)
const QP = new URLSearchParams(location.search);
// Seekers Wahl (Phase 2): Variante b, prozeduraler Marmor, schwache Adern
const MAT_VARIANT = ['a', 'b', 'c'].includes(QP.get('v')) ? QP.get('v') : 'b';
const MAT_OPTS = { veins: ['weak', 'mid', 'strong'].includes(QP.get('veins')) ? QP.get('veins') : 'weak',
                   marble: QP.get('marble') === 'cc0' ? 'cc0' : 'proc' };
const EXPOSURE_K = +(QP.get('exp') || 1);
const KEEP_ON_RECONF = new Set(['kind', 'form', 'dur']);
const DUR = { select: 0.32, bead: 0.7, side: 0.6, unfold: 0.55, reconfigure: 1.6 };
const ZETA = 0.62, SETTLE = 5.5;   // Feder: Dämpfung und Abklingmaß (e^-5.5 ≈ 0,4 % Rest am Ende)

/* ---------- optionale Module (einmal je Seite laden) ---------- */
let modsP = null;
function loadModules() {
  if (!modsP) {
    const asset = p => new URL(p, import.meta.url).href;
    modsP = Promise.all([
      import('./engrave.js').catch(() => null),
      import('./materials.js').catch(() => null),
      new GLTFLoader().loadAsync(asset('../assets/tablett.gltf.json')).catch(() => null),
      fetch(asset('../assets/tab_ringprofil.json')).then(r => r.ok ? r.json() : null).catch(() => null),
      import('../assets/tab_ringprofil.mjs').catch(() => null),
    ]).then(([engrave, materials, gltf, profile, ringMod]) => ({ engrave, materials, gltf, profile, ringMod }));
  }
  return modsP;
}

/* ---------- kleine Helfer ---------- */
const np2 = v => 2 ** Math.ceil(Math.log2(Math.max(1, v)));
const clamp01 = v => v < 0 ? 0 : v > 1 ? 1 : v;
const lerp = (a, b, t) => a + (b - a) * t;
const wrap180 = d => ((d % 360) + 540) % 360 - 180;
const nearest = (want, cur) => cur + wrap180(want - cur);
const mkCanvas = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
const now = () => performance.now() / 1000;
function cubicBezier(x1, y1, x2, y2) {
  const cx = 3 * x1, bx = 3 * (x2 - x1) - cx, ax = 1 - cx - bx, cy = 3 * y1, by = 3 * (y2 - y1) - cy, ay = 1 - cy - by;
  const X = t => ((ax * t + bx) * t + cx) * t, Y = t => ((ay * t + by) * t + cy) * t, dX = t => (3 * ax * t + 2 * bx) * t + cx;
  return p => { if (p <= 0) return 0; if (p >= 1) return 1; let t = p;
    for (let i = 0; i < 6; i++) { const d = dX(t); if (Math.abs(d) < 1e-6) break; t -= (X(t) - p) / d; t = clamp01(t); }
    return Y(t); };
}
const EASE_OVER = cubicBezier(.3, 1.25, .5, 1);       // wie heute im SVG (unfold, side)
const EASE_IN = cubicBezier(.5, 0, .9, .5);           // Wegdrehen beim Umrüsten
const EASE_RISE = cubicBezier(.25, 1.35, .45, 1);     // Hochkommen beim Umrüsten
const EASE_OUT = p => 1 - (1 - p) ** 3;

/* Gedämpfte Feder, analytisch; Dauer T legt die Kreisfrequenz fest */
function spring(from, to, v0, T) {
  const w = SETTLE / (ZETA * T), wd = w * Math.sqrt(1 - ZETA * ZETA);
  return { from, to, v0, T, w, wd, t0: now() };
}
function springAt(s, t) {
  const dt = t - s.t0; if (dt >= s.T) return [s.to, 0, true];
  const A = s.from - s.to, B = (s.v0 + ZETA * s.w * A) / s.wd, ex = Math.exp(-ZETA * s.w * dt), c = Math.cos(s.wd * dt), sn = Math.sin(s.wd * dt);
  const x = s.to + ex * (A * c + B * sn);
  const v = ex * (-ZETA * s.w * (A * c + B * sn) + (-A * s.wd * sn + B * s.wd * c));
  return [x, v, false];
}

/* SVG-Bogen (Kreis) in Punkte; liefert auch den Mittelpunkt */
function arcPts(x0, y0, r, large, sweep, x1, y1, n = 24) {
  const dx = (x0 - x1) / 2, dy = (y0 - y1) / 2, d2 = dx * dx + dy * dy; let rr = r; if (d2 > rr * rr) rr = Math.sqrt(d2);
  const co = (large !== sweep ? 1 : -1) * Math.sqrt(Math.max(0, (rr * rr - d2) / d2));
  const cx = co * dy + (x0 + x1) / 2, cy = -co * dx + (y0 + y1) / 2;
  const t0 = Math.atan2(y0 - cy, x0 - cx); let dt = Math.atan2(y1 - cy, x1 - cx) - t0;
  if (sweep && dt < 0) dt += 2 * Math.PI; if (!sweep && dt > 0) dt -= 2 * Math.PI;
  const pts = []; for (let i = 0; i <= n; i++) { const t = t0 + dt * i / n; pts.push([cx + rr * Math.cos(t), cy + rr * Math.sin(t)]); }
  return { pts, cx, cy, r: rr, t0, dt };
}
function bezPts(p0, p1, p2, p3, n = 12) {
  const out = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t;
    out.push([u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0], u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1]]); }
  return out;
}

/* ---------- Geometrie ---------- */
// Drehkörper aus dem Ringprofil. u = Winkel im Uhrzeigersinn ab 12 Uhr (0..1), v = Profil-x (0 innen, 1 außen).
// Kanten im Querschnitt scharf (jede Profilkante eigener Streifen), entlang des Umfangs weich.
function ringGeo(profile, r0, r1, seg, geo) {
  const W = (r1 - r0) * TU, R0 = r0 * TU, segs = [];
  const P = profile.pointsAnchored ? profile.pointsAnchored.map(([an, dx, y]) => [Math.min(1, Math.max(0, an === 'inner' ? dx / W : 1 - dx / W)), y]) : profile.points, m = P.length;
  for (let i = 0; i < m; i++) {
    const p = P[i], q = P[(i + 1) % m], dx = (q[0] - p[0]) * W, dy = q[1] - p[1], L = Math.hypot(dx, dy);
    if (L < 1e-7) continue; const nr = -dy / L, ny = dx / L; if (ny < -0.7) continue; // Unterseite weglassen
    segs.push([p, q, nr, ny]);
  }
  const cols = seg + 1, vc = segs.length * cols * 2;
  if (!geo || geo.userData.vc !== vc) {
    geo && geo.dispose();
    geo = new THREE.BufferGeometry(); geo.userData.vc = vc;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(vc * 3), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(vc * 2), 2));
    const idx = new (vc > 65535 ? Uint32Array : Uint16Array)(segs.length * seg * 6); let k = 0;
    for (let s = 0; s < segs.length; s++) { const b = s * cols * 2;
      for (let i = 0; i < seg; i++) { const A = b + i * 2, B = A + 1, A2 = A + 2, B2 = A + 3;
        idx[k++] = A; idx[k++] = A2; idx[k++] = B2; idx[k++] = A; idx[k++] = B2; idx[k++] = B; } }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, uv = geo.attributes.uv.array, VE = 0.02;
  let o = 0, ou = 0;
  for (const [p, q, nr, ny] of segs) for (let i = 0; i <= seg; i++) {
    const a = i / seg * 2 * Math.PI, sa = Math.sin(a), ca = Math.cos(a);
    for (const e of [p, q]) { const R = R0 + e[0] * W;
      pos[o] = R * sa; pos[o + 1] = e[1]; pos[o + 2] = -R * ca; nor[o] = nr * sa; nor[o + 1] = ny; nor[o + 2] = -nr * ca; o += 3;
      uv[ou++] = i / seg; uv[ou++] = Math.min(1 - VE, Math.max(VE, e[0])); }
  }
  geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.uv.needsUpdate = true;
  geo.computeBoundingSphere();
  return geo;
}
// flacher Kreisring-Ausschnitt in Höhe y, Winkel im Uhrzeigersinn (Grad), u entlang des Bogens, v innen→außen
function sectorGeo(r0, r1, a0, a1, y, n = 24, geo) {
  const cols = n + 1;
  if (!geo || geo.userData.cols !== cols) {
    geo && geo.dispose(); geo = new THREE.BufferGeometry(); geo.userData.cols = cols;
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(cols * 6), 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(cols * 6), 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(cols * 4), 2));
    const idx = []; for (let i = 0; i < n; i++) { const A = i * 2, B = A + 1, A2 = A + 2, B2 = A + 3; idx.push(A, A2, B2, A, B2, B); }
    geo.setIndex(idx);
  }
  const pos = geo.attributes.position.array, nor = geo.attributes.normal.array, uv = geo.attributes.uv.array;
  for (let i = 0; i <= n; i++) { const a = (a0 + (a1 - a0) * i / n) * DEG, sa = Math.sin(a), ca = Math.cos(a);
    [r0, r1].forEach((r, j) => { const o = (i * 2 + j) * 3; pos[o] = r * TU * sa; pos[o + 1] = y; pos[o + 2] = -r * TU * ca;
      nor[o] = 0; nor[o + 1] = 1; nor[o + 2] = 0; uv[(i * 2 + j) * 2] = i / n; uv[(i * 2 + j) * 2 + 1] = j; }); }
  geo.attributes.position.needsUpdate = geo.attributes.uv.needsUpdate = true; geo.computeBoundingSphere();
  return geo;
}
// Inschrift als Fläche: gerade (cx, cz in TU) oder auf einem Bogen (rMid, aMid in Grad)
// Inschrift als flache Fläche, Mitte bei (cx, cz) TU oder bei Radius r unter Winkel a (Grad), dann um a gedreht (Oberkante nach außen)
function textGeo(wTU, hTU, y, { cx = 0, cz = 0, r = 0, a = 0 } = {}) {
  const g = new THREE.PlaneGeometry(wTU, hTU, 1, 1), p = g.attributes.position, n = g.attributes.normal;
  const ca = Math.cos(a * DEG), sa = Math.sin(a * DEG), ox = r ? r * sa : cx, oz = r ? -r * ca : cz;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), yy = p.getY(i), lx = x * ca - yy * sa, lz = -(x * sa + yy * ca); // Drehung im Uhrzeigersinn von oben
    p.setXYZ(i, (ox + lx) * TU, y, (oz + lz) * TU); n.setXYZ(i, 0, 1, 0);
  }
  g.computeBoundingSphere(); return g;
}
// SVG-Umriss (x, y nach unten, TU) als flaches, leicht erhabenes Relief; Oberseite bei y0 + depth
function shapeMesh(polys, depth, y0, mat) {
  const shapes = polys.map(pts => new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x * TU, -y * TU))));
  const g = new THREE.ExtrudeGeometry(shapes, { depth, bevelEnabled: false, curveSegments: 8 });
  g.rotateX(-Math.PI / 2); g.translate(0, y0, 0);
  return new THREE.Mesh(g, mat);
}
function roundRect(x, y, w, h, r) {
  const s = new THREE.Shape(); s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h); s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r); s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y); return s;
}

/* ---------- Rückfall: Gravur (Signaturen wie Vertrag 8) ---------- */
const F_CINZEL = 'Cinzel, "Cormorant Garamond", Georgia, serif';
const F_CORM = '"Cormorant Garamond", Georgia, serif';
const F_GLYPH = '"Noto Sans Math", "Noto Sans Symbols 2", "Noto Music", "DejaVu Sans", "Noto Sans", sans-serif';
const INK = '#3a3150', INSCR = '#6b6480', SEALED = '#a39cb6', GOLDINK = '#94700f';
const G_SIZE = { dens: 19, amt: 19, temp: 19, move: 16, form: 17, dur: 17 };
const L_SIZE = { dens: 8.6, amt: 8.6, temp: 8.6, form: 8.6, dur: 8.6, kind: 9.5 };

function strip(r0, r1, pxPerTU, maxW) {
  const w = Math.min(maxW, np2(2 * Math.PI * r1 * pxPerTU)), h = Math.max(64, np2((r1 - r0) * pxPerTU * 2));
  const color = mkCanvas(w, h), height = mkCanvas(w, h), c = color.getContext('2d'), g = height.getContext('2d');
  g.fillStyle = '#808080'; g.fillRect(0, 0, w, h);
  const S = { w, h, r0, r1, color, height, c, g,
    X: a => ((a / 360) % 1 + 1) % 1 * w, Y: r => (r1 - r) / (r1 - r0) * h, sx: r => w / (2 * Math.PI * r), sy: h / (r1 - r0) };
  // fn(ctx, istHöhe, x) zeichnet am Strichpunkt x (mit Kopien über die Naht)
  S.at = (a, fn) => { const x = S.X(a); for (const off of [0, -w, w]) { const xx = x + off; if (xx < -w * .25 || xx > w * 1.25) continue;
    for (const [ctx, isH] of [[c, false], [g, true]]) { ctx.save(); fn(ctx, isH, xx); ctx.restore(); } } };
  S.text = (str, a, r, o) => S.at(a, (ctx, isH, x) => {
    ctx.setTransform(S.sx(r), 0, 0, S.sy, x, S.Y(r));
    ctx.font = `${o.weight || 600} ${o.size}px ${o.family}`; ctx.letterSpacing = `${(o.spacing || 0) * o.size}px`;
    ctx.textAlign = 'center'; ctx.textBaseline = o.baseline || 'alphabetic'; ctx.fillStyle = isH ? '#2a2a2a' : o.fill;
    o.maxTU ? ctx.fillText(str, 0, 0, o.maxTU) : ctx.fillText(str, 0, 0); });
  S.radial = (a, ra, rb, lwTU, col) => S.at(a, (ctx, isH, x) => {
    ctx.strokeStyle = isH ? '#3a3a3a' : col; ctx.lineWidth = lwTU * S.sx((ra + rb) / 2);
    ctx.beginPath(); ctx.moveTo(x, S.Y(ra)); ctx.lineTo(x, S.Y(rb)); ctx.stroke(); });
  S.circle = (r, lwTU, col) => { for (const [ctx, isH] of [[c, false], [g, true]]) {
    const y = Math.min(h - lwTU * S.sy / 2, Math.max(lwTU * S.sy / 2, S.Y(r)));
    ctx.fillStyle = isH ? '#3a3a3a' : col; ctx.fillRect(0, y - lwTU * S.sy / 2, w, lwTU * S.sy); } };
  S.out = () => ({ color, height, w, h });
  return S;
}
const FB_ENGRAVE = {
  async ready() {},
  ring(ring, { pxPerTU, maxW }) {
    const { r0, r1 } = ring, n = ring.items.length, step = 360 / n, wd = r1 - r0, mid = (r0 + r1) / 2, S = strip(r0, r1, pxPerTU, maxW);
    S.circle(r1 - 0.6, 1.2, INK); S.circle(r0 + 0.6, 1.2, INK);
    ring.items.forEach((it, k) => {
      const a = k * step;
      if (n > 1) S.radial(a - step / 2, r0, r1, 0.8, 'rgba(58,49,80,.55)');
      if (it.glyph && !ring.labelOnly)
        S.text(it.glyph, a, ring.thin ? mid : r0 + .66 * wd, { size: G_SIZE[ring.key] || 17, family: F_GLYPH, weight: 400, baseline: 'middle', fill: INK });
      if (!ring.thin && it.short) {
        const lr = ring.labelOnly ? mid - 3 : r0 + .2 * wd, sz = ring.measure ? 9 : (L_SIZE[ring.key] || 8.6);
        S.text(it.short.toUpperCase(), a, lr, { size: sz, family: F_CINZEL, spacing: ring.measure ? .12 : .08,
          fill: it.sealed ? SEALED : INSCR, maxTU: Math.max(10, step * DEG * lr - 4) });
      }
    });
    return S.out();
  },
  scale(sc, { pxPerTU }) {
    const { r0, r1 } = sc, S = strip(r0, r1, pxPerTU, 4096);
    S.circle(r1 - 0.6, 1.2, INK); S.circle(r0 + 0.6, 1.2, INK);
    for (const t of sc.ticks) {
      S.radial(t.angle, r0 + 2, r0 + (t.major ? 10 : 6), t.major ? 2 : 1, INSCR);
      if (t.major && t.label) S.text(t.label, t.angle, r0 + 20, { size: 15, family: F_CORM, baseline: 'middle', fill: INK });
    }
    for (const m of sc.marks || []) {
      S.radial(m.angle, r0 - 1, r1 - 2, 2.4, '#b08a2a');
      S.text(m.label.toUpperCase(), m.angle, r1 - 7, { size: 9.5, family: F_CINZEL, baseline: 'middle', spacing: .08, fill: GOLDINK });
    }
    for (const a of [170, 190]) S.at(a, (ctx, isH, x) => { // Mondsicheln, offen nach außen
      ctx.setTransform(S.sx(r0 + 22), 0, 0, -S.sy, x, S.Y(r0 + 22)); ctx.fillStyle = isH ? '#3a3a3a' : '#8d86a8'; ctx.beginPath();
      const A = arcPts(-7, -2, 8, 0, 0, 7, -2).pts, B = arcPts(7, -2, 6, 0, 1, -7, -2).pts;
      [...A, ...B].forEach(([px, py], i) => i ? ctx.lineTo(px, py) : ctx.moveTo(px, py)); ctx.fill(); });
    return S.out();
  },
  radius(center, { pxPerTU }) {
    const { r0, r1 } = center, mid = (r0 + r1) / 2, S = strip(r0, r1, pxPerTU, 2048);
    S.circle(r1 - 0.5, 1, INK); S.circle(r0 + 0.5, 1, INK);
    (center.options || []).forEach((o, i) => {
      const a = i * 90; S.radial(a - 45 + 3, r0, r1, 0.6, 'rgba(58,49,80,.5)'); S.radial(a + 45 - 3, r0, r1, 0.6, 'rgba(58,49,80,.5)');
      if (center.area) S.text(o.label.toUpperCase(), a, mid - 3, { size: 9.5, family: F_CINZEL, spacing: .05, fill: INK, maxTU: 80 });
    });
    return S.out();
  },
  text(str, { font, sizeTU, pxPerTU }) {
    const P = { name: [600, F_CORM, 24, 0], force: [600, F_CORM, 24, 0], center: [600, F_CINZEL, 9.5, 0, true], side: [700, F_CINZEL, 10.5, 290, true] }[font] || [600, F_CINZEL, sizeTU || 12, 0];
    const [weight, family, size, arcR, upper] = P, t = upper ? str.toUpperCase() : str, s = pxPerTU;
    const probe = mkCanvas(1, 1).getContext('2d'); probe.font = `${weight} ${size}px ${family}`;
    const total = probe.measureText(t).width, bow = arcR ? arcR * (1 - Math.cos(total / 2 / arcR)) : 0;
    const w = np2((total + size) * s), h = np2((size * 1.6 + bow) * s), color = mkCanvas(w, h), height = mkCanvas(w, h);
    for (const [cv, isH] of [[color, false], [height, true]]) { const ctx = cv.getContext('2d');
      if (isH) { ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, w, h); }
      ctx.setTransform(s, 0, 0, s, w / 2, h / 2); ctx.font = `${weight} ${size}px ${family}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = isH ? '#2a2a2a' : INK;
      if (!arcR) ctx.fillText(t, 0, 0);
      else { let x = -total / 2; for (const ch of t) { const adv = ctx.measureText(ch).width, th = (x + adv / 2) / arcR; x += adv;
        ctx.save(); ctx.translate(arcR * Math.sin(th), arcR - arcR * Math.cos(th)); ctx.rotate(th); ctx.fillText(ch, 0, 0); ctx.restore(); } } }
    return { color, height, w, h, tuW: w / s, tuH: h / s, pxPerTUTex: s };
  },
};

/* ---------- Rückfall: Material (Signatur wie Vertrag 9) ---------- */
function overMap(m) { // Gravur-Farbe liegt über dem Stein (Alpha mischt), statt ihn zu multiplizieren
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
    '#ifdef USE_MAP\n vec4 sampledDiffuseColor = texture2D( map, vMapUv );\n diffuseColor.rgb = mix( diffuseColor.rgb, sampledDiffuseColor.rgb, sampledDiffuseColor.a );\n#endif'); };
  m.customProgramCacheKey = () => 'ley-overmap'; return m;
}
function maskMap(m) { // nur die Deckkraft der Textur zählt, Farbe kommt aus material.color
  m.onBeforeCompile = sh => { sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>',
    '#ifdef USE_MAP\n diffuseColor.a *= texture2D( map, vMapUv ).a;\n#endif'); };
  m.customProgramCacheKey = () => 'ley-maskmap'; return m;
}
function fallbackMaterials(renderer) {
  const pm = new THREE.PMREMGenerator(renderer), room = new RoomEnvironment();
  const envMap = pm.fromScene(room, 0.04).texture; pm.dispose(); room.traverse(o => { o.geometry && o.geometry.dispose(); o.material && o.material.dispose(); });
  const std = o => new THREE.MeshStandardMaterial(o);
  return {
    envMap, toneMapping: THREE.NeutralToneMapping, toneMappingExposure: 1.0,
    marble: std({ color: 0xf2eff5, roughness: .5, metalness: 0 }),
    ringStone: ({ color, height }) => overMap(std({ color: 0xf3f0f6, roughness: .45, metalness: 0, map: color || null, bumpMap: height || null, bumpScale: 1.6 })),
    moonsilver: std({ color: 0xcfc9e3, roughness: .28, metalness: .9 }),
    inlay: std({ color: 0x231b36, roughness: .35, metalness: .1 }),
    gold: std({ color: 0xe2bd5c, roughness: .3, metalness: 1 }),
    leyGlow: new THREE.MeshBasicMaterial({ color: 0x5b43b8, transparent: true }),
    leyGlowNow: new THREE.MeshBasicMaterial({ color: 0x8d86a8, transparent: true }),
    selectGlow: null, // B nimmt dann den eigenen Verlauf (siehe glowMaterial)
    _fallback: true,
  };
}
const FB_PROFILE = { points: [[0, 0], [0, .44], [.05, .5], [.95, .5], [1, .44], [1, 0]], topY: .5 };

/* ---------- der Renderer ---------- */
function createThree(layerEl, { onEvent } = {}) {
  let dead = false, isReady = false;
  const S = {
    view: null, rings: new Map(), leaving: new Set(), anim: null, springs: new Set(), drag: null, press: null,
    side: 'then', busy: false, reduce: false, outerR: 264, outerTw: null, bead: { angle: 0, spring: null },
    focus: null, texts: {}, raf: 0, pulseT: 0, dirtyProxies: true,
  };
  const mobile = Math.min(screen.width, screen.height) < 700 || matchMedia('(pointer: coarse)').matches;
  const PX_PER_TU = mobile ? 2.5 : 4, MAX_W = mobile ? 2048 : 4096;

  /* DOM */
  const wrap = document.createElement('div'); wrap.style.cssText = 'position:relative;width:100%;';
  const canvas = document.createElement('canvas');
  canvas.style.cssText = 'display:block;width:100%;aspect-ratio:1/1;height:auto;touch-action:none;user-select:none;-webkit-user-select:none;outline:none;';
  canvas.setAttribute('role', 'img'); canvas.setAttribute('aria-label', 'The Leywielder tablet: turn the rings and the dials');
  const proxyLayer = document.createElement('div'); proxyLayer.style.cssText = 'position:absolute;inset:0;pointer-events:none;';
  wrap.append(canvas, proxyLayer); layerEl.appendChild(wrap);
  ensureStyle();

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' }); }
  catch (e) { const ready = Promise.reject(e); ready.catch(() => {}); return { ready, show() {}, destroy() { layerEl.replaceChildren(); } }; }
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = false;
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(20, 1, 80, 160);
  // Kamera: Neigung und Sichtfeld (Sichtfeld bestimmt den Abstand, also die Stärke der Perspektive).
  // Per Adresse einstellbar: ?tilt=<Grad>&fov=<Grad> (Orchestrator, nach Seekers "zu flach")
  const camQ = (k, d, lo, hi) => { const v = parseFloat(QP.get(k)); return Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d; };
  const CAM = { tilt: camQ('tilt', 22, 0, 60) * DEG, dist: 20 / Math.tan(camQ('fov', 32, 8, 70) / 2 * DEG) };
  // Ringstaffel: innen höher, je Ring STEP cm über dem nächsten äußeren; Radiusring und Mitte je eine Stufe darüber
  const STEP = camQ('step', .08, 0, .3), DEEP = -1.2;      // Ringböden tief unter das Bett, damit gehobene Ringe nicht schweben
  // Maus-Parallaxe: Neigung ±4°, Drehung um Y ±5°, Nachlauf ~0,4 s
  const PAR = { tilt: 4 * DEG, yaw: 5 * DEG, tau: .13, x: 0, y: 0, tx: 0, ty: 0, moving: false };
  camera.up.set(0, 0, -1);

  const fixed = new THREE.Group(), ringsG = new THREE.Group(), deco = new THREE.Group();
  scene.add(fixed, ringsG, deco);
  let E = FB_ENGRAVE, M = null, PROF = FB_PROFILE, TOP = FB_PROFILE.topY, RING = null, fallbacks = [];
  // Ring-Drehkörper: Es ringArrays (feste Fase in cm, nur die Lauffläche streckt sich), sonst eigenes ringGeo
  let PROF_DEEP = null;
  function deepProfile() { // Böden der Ringe auf DEEP; nur die Unterkante, Lauffläche und Fasen bleiben
    if (PROF_DEEP && PROF_DEEP.src === PROF) return PROF_DEEP;
    const P = JSON.parse(JSON.stringify(PROF)), key = P.pointsAnchored ? 'pointsAnchored' : 'points';
    const ys = P[key].map(q => q[q.length - 1]), lo = Math.min(...ys);
    P[key].forEach(q => { if (q[q.length - 1] <= lo + 1e-6) q[q.length - 1] = DEEP; });
    P.src = PROF; return (PROF_DEEP = P);
  }
  // Seitenwände dunkler (Vertex-Farbe nach Normalenrichtung), damit jede Stufe als Kante liest
  function wallTone(geo) {
    const n = geo.attributes.normal.array, cnt = n.length / 3;
    let c = geo.attributes.color; if (!c || c.count !== cnt) { c = new THREE.BufferAttribute(new Float32Array(cnt * 3), 3); geo.setAttribute('color', c); }
    for (let i = 0; i < cnt; i++) { const ny = n[i * 3 + 1], k = ny > .9 ? 1 : ny > .3 ? .86 : .66; c.array[i * 3] = c.array[i * 3 + 1] = c.array[i * 3 + 2] = k; }
    c.needsUpdate = true; return geo;
  }
  function ringShape(r0, r1, seg, geo) { return wallTone(ringShapeRaw(r0, r1, seg, geo)); }
  function ringShapeRaw(r0, r1, seg, geo) {
    if (!RING) return ringGeo(deepProfile(), r0, r1, seg, geo);
    const a = RING.ringArrays(deepProfile(), r0, r1, { segments: seg });
    if (geo && geo.userData.vc === a.position.length / 3) {
      geo.attributes.position.array.set(a.position); geo.attributes.normal.array.set(a.normal); geo.attributes.uv.array.set(a.uv);
      geo.attributes.position.needsUpdate = geo.attributes.normal.needsUpdate = geo.attributes.uv.needsUpdate = true;
    } else {
      geo && geo.dispose(); geo = new THREE.BufferGeometry(); geo.userData.vc = a.position.length / 3;
      geo.setAttribute('position', new THREE.BufferAttribute(a.position, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
      geo.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2)); geo.setIndex(new THREE.BufferAttribute(a.index, 1));
    }
    geo.computeBoundingSphere(); return geo;
  }
  const owned = { geos: new Set(), mats: new Set(), texs: new Set() }; // was B selbst angelegt hat
  const G = g => (owned.geos.add(g), g), Mt = m => (owned.mats.add(m), m);
  let texBytes = 0; const texSize = new Map();

  /* Texturen aus Canvas (Vertrag 8: color sRGB, height linear); nach dem Hochladen Canvas freigeben */
  function canvasTex(cv, isHeight) {
    const t = new THREE.CanvasTexture(cv);
    if (isHeight) { t.colorSpace = THREE.NoColorSpace; t.format = THREE.RedFormat; } else t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
    t.anisotropy = renderer.capabilities.getMaxAnisotropy();
    t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
    owned.texs.add(t); const b = Math.round(cv.width * cv.height * (isHeight ? 1 : 4) * 4 / 3); texSize.set(t, b); texBytes += b;
    renderer.initTexture(t);
    try { cv.width = 1; cv.height = 1; } catch (e) {}
    return t;
  }
  function freeTex(t) { if (!t) return; t.dispose(); owned.texs.delete(t); texBytes -= texSize.get(t) || 0; texSize.delete(t); }
  // Streifen: Texeldichte isotrop (Phase 3). C zeichnet radial ~4× dichter als entlang des Umfangs; an den Bilddiagonalen
  // wählte die GPU dadurch zu grobe Mip-Stufen. Höhe darum auf np2((r1 − r0) · w / (2π·r1)), mindestens 32.
  function isoStrip(out, r0, r1) {
    const want = Math.max(32, np2((r1 - r0) * out.w / (2 * Math.PI * r1)));
    if (!(want < out.h)) return out;
    const shrink = cv => { const c = mkCanvas(out.w, want), x = c.getContext('2d'); x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high';
      x.drawImage(cv, 0, 0, out.w, want); try { cv.width = cv.height = 1; } catch (e) {} return c; };
    return Object.assign({}, out, { color: shrink(out.color), height: shrink(out.height), h: want });
  }
  function bakeTextures(out, ink, r0, r1) {
    if (r1 && QP.get('iso') !== '0') out = isoStrip(out, r0, r1);   // ?iso=0 nur zum Vergleich
    if (ink) inkUp(out.color);
    return { color: canvasTex(out.color, false), height: canvasTex(out.height, true), w: out.w, h: out.h };
  }
  // ringStone (D) setzt needsUpdate, wenn Anisotropie oder Farbraum anders sind; die Canvas sind dann schon freigegeben.
  // Darum die Versionsnummern danach zurücksetzen (hochgeladen ist längst) und unsere Anisotropie behalten.
  function stoneFor(tex) {
    const keep = [tex.color, tex.height].map(t => [t, t.version, t.source.version, t.anisotropy]);
    const m = M.ringStone({ color: tex.color, height: tex.height });
    for (const [t, v, sv, an] of keep) { t.version = v; t.source.version = sv; t.anisotropy = an; }
    return lightRing(m);
  }
  // Ringe heller als der Plattenmarmor (Phase 3): weniger Adern, hellerer Grund, damit die Gravur ≥ 7:1 erreicht
  const RING_BODY_B = new THREE.Color('#eef0f5'), RING_VEIN = .3;
  function lightRing(m) {
    const orig = m.onBeforeCompile;
    m.onBeforeCompile = (sh, r) => { if (orig) orig.call(m, sh, r);
      if (sh.uniforms.uVeinK) { sh.uniforms.uVeinK = { value: sh.uniforms.uVeinK.value * RING_VEIN }; sh.uniforms.uFineK = { value: sh.uniforms.uFineK.value * RING_VEIN };
        sh.uniforms.uBodyB = { value: RING_BODY_B }; } };
    return m;
  }
  // Lesbarkeit der Streifengravur: Deckung angehoben (a' = 1 − (1 − a)^INK_A); Ton nach Helligkeit zum Gravurton gezogen:
  // Inschrift, Glyphe, Kanten voll dunkel, gesiegelte (helle) Felder bleiben sichtbar heller.
  const INK_A = 3.2, INK_GROW = .95, INK_DARK = '#201a33';
  function inkUp(cv) {
    const ctx = cv.getContext('2d', { willReadFrequently: true }), w = cv.width, h = cv.height;
    const img = ctx.getImageData(0, 0, w, h), d = img.data, ink = new THREE.Color(INK_DARK);
    const sr = ink.clone().convertLinearToSRGB(), tr = sr.r * 255, tg = sr.g * 255, tb = sr.b * 255;
    for (let i = 0; i < d.length; i += 4) { const a = d[i + 3]; if (!a) continue;
      const L = (d[i] + d[i + 1] + d[i + 2]) / 765, q = Math.min(1, Math.max(0, (L - .5) / .3)), k = .92 * (1 - q * q * (3 - 2 * q)) + .25 * q * q * (3 - 2 * q);
      d[i] += (tr - d[i]) * k; d[i + 1] += (tg - d[i + 1]) * k; d[i + 2] += (tb - d[i + 2]) * k;
      d[i + 3] = 255 * (1 - Math.pow(1 - a / 255, INK_A)); }
    // leicht verbreitern (3×3-Maximum, 85 %): Striche der kleinen Inschriften sind sonst nur gut ein Bildpunkt breit
    const src = new Uint8ClampedArray(w * h); for (let i = 0; i < w * h; i++) src[i] = d[i * 4 + 3];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; let m = 0;
      for (let dy = -1; dy <= 1; dy++) { const yy = y + dy; if (yy < 0 || yy >= h) continue;
        for (let dx = -1; dx <= 1; dx++) { const v = src[yy * w + ((x + dx + w) % w)]; if (v > m) m = v; } }
      const nv = Math.max(src[i], m * INK_GROW); if (nv > src[i]) { if (!src[i]) { const j = i * 4; let best = -1;
          for (let dy = -1; dy <= 1 && best < 0; dy++) for (let dx = -1; dx <= 1; dx++) { const yy = y + dy; if (yy < 0 || yy >= h) continue; const k = yy * w + ((x + dx + w) % w); if (src[k] === m) { best = k; break; } }
          if (best >= 0) { d[j] = d[best * 4]; d[j + 1] = d[best * 4 + 1]; d[j + 2] = d[best * 4 + 2]; } }
        d[i * 4 + 3] = nv; } }
    ctx.putImageData(img, 0, 0);
  }

  /* Materialien, die B je Objekt braucht */
  let glowTex = null;
  function glowTexture() {
    if (glowTex) return glowTex;
    const c = mkCanvas(128, 32), x = c.getContext('2d'), img = x.createImageData(128, 32);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 128; i++) { const u = (i + .5) / 128 * 2 - 1, v = (j + .5) / 32 * 2 - 1;
      const a = Math.exp(-2.2 * u * u) * (1 - Math.pow(Math.abs(v), 6)), o = (j * 128 + i) * 4; img.data[o] = img.data[o + 1] = img.data[o + 2] = 255; img.data[o + 3] = Math.round(255 * a); }
    x.putImageData(img, 0, 0);
    glowTex = new THREE.CanvasTexture(c); glowTex.colorSpace = THREE.SRGBColorSpace; owned.texs.add(glowTex); return glowTex;
  }
  let glowMat, glowMatNow, lockMat, dimMat, focusMat, leyLineMat, leyLineMatNow, leyHaloMat, sigilMat, rimOn, markThen, markNow;
  let frameMat, moonMat, bandMat, bandMatNow, gemNowMat, gemEdge, gemEdgeNow, contactMat;
  // Klon mit Ds Shader-Eingriff (clone() übernimmt onBeforeCompile nicht)
  const cloneMat = m => { const c = m.clone(); c.onBeforeCompile = m.onBeforeCompile; c.customProgramCacheKey = m.customProgramCacheKey; return Mt(c); };
  // Gravur des gewählten Felds: dieselbe Farbtextur als Maske, violett und kräftig, mit leichtem Glimmen aus einer groben Mip-Stufe
  function inkMaterial() {
    return Mt(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, toneMapped: false,
      polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      uniforms: { map: { value: null }, ink: { value: new THREE.Color('#4a2fb0') }, glow: { value: new THREE.Color('#9a84f0') }, glowK: { value: .55 }, op: { value: 1 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D map; uniform vec3 ink; uniform vec3 glow; uniform float glowK; uniform float op; varying vec2 vUv;
        void main(){ float a = texture2D(map, vUv).a; float g = clamp(texture2D(map, vUv, 2.5).a * 2.0, 0.0, 1.0) * glowK;
          float al = max(a, g); if (al < .004) discard; gl_FragColor = vec4(mix(glow, ink, a / max(al, 1e-3)), al * op);
          #include <colorspace_fragment>
        }` }));
  }
  function makeOwnMaterials() {
    const basic = o => Mt(new THREE.MeshBasicMaterial(Object.assign({ transparent: true, depthWrite: false }, o)));
    if (M.selectGlow) { glowMat = M.selectGlow; glowMatNow = M.selectGlow; }
    else { glowMat = basic({ color: 0x7b5cff, opacity: .42, map: glowTexture() }); glowMatNow = basic({ color: 0x8d86a8, opacity: .45, map: glowTexture() }); }
    lockMat = basic({ color: 0x2a2438, opacity: .12 });
    dimMat = basic({ color: 0xece8f0, opacity: .65 });
    focusMat = basic({ color: 0x7b5cff, opacity: .95 });
    leyLineMat = Mt(M.leyGlow.clone()); leyLineMat.transparent = true; leyLineMat.depthWrite = false;
    leyLineMatNow = basic({ color: 0x6b6480, toneMapped: false });                       // SVG: Linie #6b6480 bei "as it is"
    leyHaloMat = basic({ color: 0x7b5cff, opacity: .35, map: glowTexture(), toneMapped: false });
    sigilMat = cloneMat(M.moonsilver);
    // Rahmen und Pilaster: Ds Silber spiegelte bei senkrechter Kamera die helle Umgebung als reines Weiß (255) und die Wände schwarz.
    // Eigener Klon: dunkler und rauer, so bleibt Schattierung.
    frameMat = cloneMat(M.moonsilver);
    if (frameMat.color) frameMat.color.set('#a9a6ba'); frameMat.roughness = .62 / .75; if ('anisotropy' in frameMat) frameMat.anisotropy = 0; frameMat.envMapIntensity = .85;
    moonMat = Mt(new THREE.MeshStandardMaterial({ color: '#8d86a8', roughness: .55, metalness: .25 }));   // Eckmonde dezent wie im SVG
    bandMat = basic({ color: 0x7b5cff, opacity: .14, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    bandMatNow = basic({ color: 0x8d86a8, opacity: .18, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    gemNowMat = Mt(new THREE.MeshStandardMaterial({ color: '#c9c4dc', roughness: .35, metalness: .45 }));
    { const c = mkCanvas(4, 64), x = c.getContext('2d'), g = x.createLinearGradient(0, 64, 0, 0); // v 0 innen (dunkel) → 1 außen
      g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(.35, 'rgba(255,255,255,.35)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 4, 64);
      const t = new THREE.CanvasTexture(c); owned.texs.add(t);
      contactMat = basic({ color: 0x1a1428, opacity: .32, alphaMap: t, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); }
    gemEdge = basic({ color: 0xffffff, opacity: .95, toneMapped: false }); gemEdgeNow = basic({ color: 0x6b6480, opacity: 1, toneMapped: false });
    rimOn = M.leyGlow;
    markThen = M.moonsilver; markNow = M.leyGlow;
  }

  /* ---------- feste Teile ---------- */
  const fx = {}; // Verweise auf feste Teile
  function buildFixed(gltf) {
    const parts = [];
    const byName = n => { if (!gltf) return null; let o = gltf.scene.getObjectByName(n); if (!o) gltf.scene.traverse(x => { if (!o && x.name && x.name.startsWith(n)) o = x; }); return o; };
    // Materialien per Name auf Ds Materialien (scale_face bekommt die Skalengravur, siehe bakeScale)
    const byMat = { marble: M.marble, moonsilver: M.moonsilver, inlay: M.inlay, gold: M.gold };
    const take = (n, over = {}) => { const o = byName(n); if (!o) return null; o.removeFromParent(); o.position.set(0, 0, 0);
      o.traverse(x => { if (!x.isMesh || (x.userData && x.userData.keepMaterial)) return; const nm = x.material && x.material.name;
        const m = over[nm] || byMat[nm]; if (m) { if (x.material !== m) x.material.dispose && x.material.dispose(); x.material = m; } });
      fixed.add(o); return o; };
    // Platte
    const platte = take('tab_platte', { moonsilver: moonMat });
    if (!platte) {
      parts.push('Platte');
      const sh = roundRect(-377 * TU, -377 * TU, 754 * TU, 754 * TU, 30 * TU);
      const g = G(new THREE.ExtrudeGeometry(sh, { depth: 2.4, bevelEnabled: true, bevelThickness: .08, bevelSize: .08, bevelSegments: 2, curveSegments: 10 }));
      g.rotateX(-Math.PI / 2); g.translate(0, -2.48, 0);
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) + 377 * TU) / (754 * TU), (uv.getY(i) + 377 * TU) / (754 * TU));
      fixed.add(new THREE.Mesh(g, M.marble));
      // gestrichelter Innenrahmen 728 × 728, Ecken r 20
      const pts = roundRect(-364 * TU, -364 * TU, 728 * TU, 728 * TU, 20 * TU).getPoints(12).map(p => new THREE.Vector3(p.x, .004, p.y));
      const lg = G(new THREE.BufferGeometry().setFromPoints(pts)), lm = Mt(new THREE.LineDashedMaterial({ color: 0x8d86a8, dashSize: 2 * TU, gapSize: 5 * TU, transparent: true, opacity: .55 }));
      const line = new THREE.Line(lg, lm); line.computeLineDistances(); fixed.add(line);
    }
    take('tab_rahmen', { moonsilver: frameMat });
    const pil = take('tab_pilaster', { moonsilver: frameMat });
    if (pil) for (let k = 1; k < 4; k++) { const c = pil.clone(); c.rotation.y = k * Math.PI / 2; fixed.add(c); } // Ursprung Mitte, sitzt bei 12 Uhr
    if (!take('tab_scheibenbett')) {
      parts.push('Scheibenbett');
      fixed.add(new THREE.Mesh(G(ringGeo({ points: [[0, 0], [0, .06], [1, .06], [1, 0]] }, 0.01, 298, 96)), Mt(new THREE.MeshStandardMaterial({ color: 0xe9e5ee, roughness: .6 }))));
      fixed.add(new THREE.Mesh(G(ringGeo({ points: [[0, 0], [0, .14], [1, .14], [1, 0]] }, 297, 300.5, 192)), M.moonsilver));
    }
    // Skala: Gravur zur Laufzeit; tab_skala bekommt sie, wenn es UVs nach Vertrag 8 hat, sonst baut B die Skala selbst
    const sk = byName('tab_skala'); fx.scaleFace = [];
    if (sk) { sk.traverse(x => { if (x.isMesh && x.material && x.material.name === 'scale_face' && x.geometry.attributes.uv) fx.scaleFace.push(x); });
      if (fx.scaleFace.length) { take('tab_skala'); fx.scaleTop = new THREE.Box3().setFromObject(sk).max.y; } }
    if (!fx.scaleFace.length) { parts.push('Skala');
      const skMesh = new THREE.Mesh(G(ringGeo({ points: [[0, 0], [0, .44], [.02, .474], [.98, .474], [1, .44], [1, 0]] }, 266, 298, 256)), M.marble);
      fixed.add(skMesh); fx.scaleTop = .474; fx.scaleFace = [skMesh]; }
    // Mitte: Stein, Innenring, Sigille
    const stone = take('tab_stein', { moonsilver: frameMat });
    fx.centerG = new THREE.Group(); deco.add(fx.centerG); fx.radiusG = new THREE.Group(); deco.add(fx.radiusG);
    fx.centerLift = fx.radiusLift = 0;
    fx.stoneTop = stone ? new THREE.Box3().setFromObject(stone).max.y : .42;
    if (!stone) { parts.push('Mitte');
      const g = G(new THREE.CylinderGeometry(52 * TU, 52 * TU, .42, 96)); g.translate(0, .21, 0); fixed.add(new THREE.Mesh(g, M.inlay)); }
    else { stone.removeFromParent(); fx.centerG.add(stone); }
    fx.stoneBot = stone ? new THREE.Box3().setFromObject(stone).min.y : 0;
    { const g = G(new THREE.CylinderGeometry(51.95 * TU, 51.95 * TU, 1, 96, 1, true)); g.translate(0, .5, 0); // Sockel unter der gehobenen Mitte
      fx.pedestal = new THREE.Mesh(g, M.inlay); fx.pedestal.position.y = -.316; fx.pedestal.scale.y = .001; fixed.add(fx.pedestal); }
    fx.rim = new THREE.Mesh(G(ringGeo({ points: [[0, 0], [0, .03], [1, .03], [1, 0]] }, 50.6, 53.4, 128)), M.moonsilver); fx.rim.position.y = fx.stoneTop; fx.centerG.add(fx.rim);
    if (!stone) { const inner = new THREE.Mesh(G(ringGeo({ points: [[0, 0], [0, .02], [1, .02], [1, 0]] }, 45.6, 46.4, 128)), M.moonsilver); inner.position.y = fx.stoneTop; fx.centerG.add(inner); }
    let emb = take('tab_emblem', { moonsilver: sigilMat }); if (emb) { emb.removeFromParent(); fx.centerG.add(emb); }
    if (!emb) {
      parts.push('Sigille');
      const T = ([x, y]) => [.68 * x, -6 + .68 * y];
      const bowl = [...arcPts(-32, -2, 32, 0, 0, 32, -2).pts, ...arcPts(32, -2, 40, 0, 1, -32, -2).pts.slice(1, -1)].map(T);
      const A = arcPts(-7, -19, 13, 1, 0, 7, -19, 32), outer = [], inn = [];
      A.pts.forEach(([x, y]) => { const dx = x - A.cx, dy = y - A.cy, l = Math.hypot(dx, dy); outer.push([A.cx + dx * (l + 1.5) / l, A.cy + dy * (l + 1.5) / l]); inn.push([A.cx + dx * (l - 1.5) / l, A.cy + dy * (l - 1.5) / l]); });
      const ring = [...outer, ...inn.reverse()].map(T);
      const drop = [...bezPts([0, 33], [-5, 40], [-5, 46], [0, 47]), ...bezPts([0, 47], [5, 46], [5, 40], [0, 33]).slice(1, -1)].map(T);
      emb = shapeMesh([bowl, ring, drop], .06, fx.stoneTop, sigilMat); owned.geos.add(emb.geometry); fx.centerG.add(emb);
    }
    fx.emblem = emb;
    // Eckmonde
    const moon = [...arcPts(-16, -5, 18, 0, 0, 16, -5).pts, ...arcPts(16, -5, 14, 0, 1, -16, -5).pts.slice(1, -1)];
    const dot = []; for (let i = 0; i < 16; i++) dot.push([2.2 * Math.cos(i / 16 * 2 * Math.PI), 10 + 2.2 * Math.sin(i / 16 * 2 * Math.PI)]);
    if (!platte) for (const [cx, cy] of [[-294, -276], [294, -276], [-294, 276], [294, 276]]) { // im GLB als Relief der Platte
      const m = shapeMesh([moon.map(([x, y]) => [x + cx, y + cy]), dot.map(([x, y]) => [x + cx, y + cy])], .05, 0, M.moonsilver);
      owned.geos.add(m.geometry); fixed.add(m);
    }
    // Perle
    let bead = take('tab_perle'); fx.beadPivot = new THREE.Group(); deco.add(fx.beadPivot);
    if (bead) { bead.removeFromParent(); fx.beadPivot.add(bead); } // Ursprung Mitte, sitzt bei 12 Uhr
    else { const g = G(new THREE.SphereGeometry(9 * TU, 32, 16)); g.scale(1, .55, 1); bead = new THREE.Mesh(g, M.gold);
      bead.position.set(0, fx.scaleTop + 9 * TU * .35, -282 * TU); fx.beadPivot.add(bead); }
    // Ley-Linie (Fassung, Leuchtband) und Edelstein
    fx.ley = new THREE.Group(); deco.add(fx.ley);
    // Kern 1,6 TU flach knapp über der Lauffläche, Glimmen darunter; Band und Gravur des gewählten Felds liegen darüber
    const core = G(new THREE.PlaneGeometry(1.6 * TU, 1)); core.rotateX(-Math.PI / 2); core.translate(0, 0, -.5);
    fx.leyCore = new THREE.Mesh(core, leyLineMat); fx.leyCore.position.y = TOP + .002; fx.leyCore.renderOrder = 2;
    const halo = G(new THREE.PlaneGeometry(1, 1)); halo.rotateX(-Math.PI / 2); halo.translate(0, 0, -.5);
    fx.leyHalo = new THREE.Mesh(halo, leyHaloMat); fx.leyHalo.position.y = TOP + .001; fx.leyHalo.scale.x = 6 * TU; fx.leyHalo.renderOrder = 1;
    fx.ley.add(fx.leyHalo, fx.leyCore); fx.ley.visible = false; // Ley-Linie liegt jetzt je Ring (Staffel)
    const gemG = new THREE.BufferGeometry(); // Raute: Spitze außen (+9), Seiten ±9, innen −11, First 0,3 cm
    const P = [[0, 0, -9], [9, 0, 0], [0, 0, 11], [-9, 0, 0]].map(([x, y, z]) => [x * TU, y, z * TU]), apex = [0, .3, 0], tri = [];
    for (let i = 0; i < 4; i++) { const a = P[i], b = P[(i + 1) % 4]; tri.push(...apex, ...b, ...a); }
    gemG.setAttribute('position', new THREE.Float32BufferAttribute(tri, 3)); gemG.computeVertexNormals(); G(gemG);
    fx.gem = new THREE.Mesh(gemG, M.leyGlow); fx.gem.position.y = Math.max(TOP, fx.scaleTop) + .02; deco.add(fx.gem); // ragt über die Skala
    { // Kante um den Edelstein (SVG: Rand weiß bei then, #6b6480 bei now)
      const rh = (k) => new THREE.Path([[0, -9], [9, 0], [0, 11], [-9, 0], [0, -9]].map(([x, z]) => new THREE.Vector2(x * k * TU, -z * k * TU)));
      const sh = new THREE.Shape(rh(1.22).getPoints()); sh.holes.push(rh(.98));
      const g = G(new THREE.ShapeGeometry(sh)); g.rotateX(-Math.PI / 2);
      fx.gemEdge = new THREE.Mesh(g, gemEdge); fx.gemEdge.position.y = .004; fx.gemEdge.renderOrder = 3; fx.gem.add(fx.gemEdge); }
    // Abdunkeln der Mitte bei busy
    fx.dim = new THREE.Mesh(G(sectorGeo(0, 75, 0, 360, fx.stoneTop + .1, 96)), dimMat); fx.dim.visible = false; fx.centerG.add(fx.dim);
    // Radiusring (Laufzeit)
    fx.radius = new THREE.Mesh(G(ringShape(56, 74, 128)), M.marble); fx.radiusG.add(fx.radius); // Profil wie die Ringe
    fx.radiusContact = new THREE.Mesh(G(sectorGeo(56.05, 60.5, 0, 360, TOP + .003, 128)), contactMat); fx.radiusContact.renderOrder = 1; fx.radiusG.add(fx.radiusContact);
    fx.radiusTop = TOP; fx.radSel = [];
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(G(sectorGeo(56.5, 73.5, i * 90 - 42, i * 90 + 42, fx.radiusTop + .01, 16)),
      Mt(new THREE.MeshBasicMaterial({ color: 0x7b5cff, transparent: true, opacity: .2, depthWrite: false }))); m.visible = false; fx.radiusG.add(m); fx.radSel.push(m); }
    fx.marks = new THREE.Group(); deco.add(fx.marks);
    fx.focus = new THREE.Group(); deco.add(fx.focus);
    if (parts.length && gltf) console.warn('three: tablett.glb ohne', parts.join(', '), '- einfache Geometrie');
    if (parts.length) fallbacks.push((gltf ? 'GLB-Teile fehlen: ' : 'tablett.glb fehlt: ') + parts.join(', '));
  }

  /* Skala und Radiusring gravieren */
  let scaleTex = null, scaleSig = '', radTex = null, radSig = '';
  function bakeScale(sc) {
    const sig = JSON.stringify([sc.r0, sc.r1, sc.ticks.length, sc.marks]); if (sig === scaleSig) return; scaleSig = sig;
    if (scaleTex) { freeTex(scaleTex.color); freeTex(scaleTex.height); scaleTex.mat.dispose(); owned.mats.delete(scaleTex.mat); }
    const tx = bakeTextures(E.scale(sc, { pxPerTU: PX_PER_TU }), true, sc.r0, sc.r1); tx.mat = Mt(stoneFor(tx));
    fx.scaleFace.forEach(x => { x.material = tx.mat; }); scaleTex = tx;
    // goldene Marken Lehrling/Magister als Einlage
    fx.marks.clear();
    for (const m of sc.marks || []) { const g = G(sectorGeo(sc.r0 - 1, sc.r1 - 2, m.angle - .25, m.angle + .25, fx.scaleTop + .006, 1));
      fx.marks.add(new THREE.Mesh(g, M.gold)); }
  }
  function bakeRadius(c) {
    const sig = JSON.stringify([c.r0, c.r1, c.area, c.options]); if (sig === radSig) return; radSig = sig;
    if (radTex) { freeTex(radTex.color); freeTex(radTex.height); radTex.mat.dispose(); owned.mats.delete(radTex.mat); }
    if (c.r0 !== 56 || c.r1 !== 74) { const g = ringShape(c.r0, c.r1, 128, fx.radius.geometry); if (g !== fx.radius.geometry) { owned.geos.add(g); fx.radius.geometry = g; } }
    const tx = bakeTextures(E.radius(c, { pxPerTU: PX_PER_TU }), true, c.r0, c.r1); tx.mat = Mt(stoneFor(tx));
    tx.mat.vertexColors = true; fx.radius.material = tx.mat; radTex = tx;
  }

  /* flache Inschriften (Name, Kraftzeile, Mitte, SHALL BE, AS IT IS): B nimmt die Deckkraft als Maske, Farbe setzt B */
  function inscription(key, str, opt) {
    let t = S.texts[key];
    if (t && t.str === str && t.sig === opt.sig) { t.mat.color.set(opt.color); return t; }
    if (t) { t.mesh.removeFromParent(); t.mesh.geometry.dispose(); owned.geos.delete(t.mesh.geometry); freeTex(t.tex.color); freeTex(t.tex.height); t.mat.dispose(); owned.mats.delete(t.mat); }
    if (!str) { delete S.texts[key]; return null; }
    const out = E.text(str, { font: opt.font, sizeTU: opt.sizeTU, pxPerTU: PX_PER_TU });
    const tuW = out.tuW || out.w / PX_PER_TU, tuH = out.tuH || out.h / PX_PER_TU, tex = bakeTextures(out);
    const mat = Mt(maskMap(new THREE.MeshStandardMaterial({ color: opt.color, map: tex.color, bumpMap: tex.height, bumpScale: .8,
      transparent: true, depthWrite: false, metalness: opt.metal || 0, roughness: opt.metal ? .35 : .6, polygonOffset: true, polygonOffsetFactor: -2 })));
    const geo = G(textGeo(tuW, tuH, opt.y, opt.place));
    const mesh = new THREE.Mesh(geo, mat); mesh.renderOrder = 2; (key === 'center' ? fx.centerG : deco).add(mesh);
    t = S.texts[key] = { str, sig: opt.sig, tex, mat, mesh, w: tuW, h: tuH, place: opt.place }; return t;
  }

  /* ---------- Ringe ---------- */
  const ringSig = rv => JSON.stringify([rv.n, rv.thin, rv.labelOnly, rv.measure, rv.items.map(i => [i.id, i.glyph, i.short, i.sealed])]);
  // Backen: je Ring ein Auftrag; zwischen den Aufträgen gibt der Renderer ab (C: voller Neubau ≈ 1 s).
  // Bis die Gravur da ist, trägt ein neuer Ring blanken Stein, ein bestehender seine alte (gestreckte) Gravur.
  const bakeQ = []; let bakeTimer = 0;
  function bakeRing(e) {
    e.sig = ringSig(e.rv); e.bakedR = [e.r0, e.r1];
    if (S.syncBake) return doBakeRing(e);
    const i = bakeQ.indexOf(e); if (i >= 0) bakeQ.splice(i, 1); bakeQ.push(e); pumpBakes();
  }
  function pumpBakes() {
    if (bakeTimer || dead) return;
    bakeTimer = setTimeout(() => { bakeTimer = 0; const e = bakeQ.shift(); if (e && !e.disposed) { doBakeRing(e); invalidate(); } if (bakeQ.length) pumpBakes(); }, 0);
  }
  function doBakeRing(e) {
    const tex = bakeTextures(E.ring(Object.assign({}, e.rv, { r0: e.r0, r1: e.r1 }), { pxPerTU: PX_PER_TU, maxW: MAX_W }), true, e.r0, e.r1);
    if (e.tex) { freeTex(e.tex.color); freeTex(e.tex.height); }
    if (e.mat) { e.mat.dispose(); owned.mats.delete(e.mat); }
    e.tex = tex; e.mat = Mt(stoneFor(tex)); e.mat.vertexColors = true; e.inkMat.uniforms.map.value = tex.color;
    e.mesh.material = e.mat; e.sig = ringSig(e.rv); e.bakedR = [e.r0, e.r1];
    setOpacity(e, e.opacity);
  }
  function makeRing(rv) {
    const e = { key: rv.key, rv, r0: rv.r0, r1: rv.r1, seg: rv.r1 < 150 ? 160 : 224, theta: -rv.sel * 360 / rv.n, offset: 0, opacity: 1,
      root: new THREE.Group(), spin: new THREE.Group(), spring: null };
    e.geo = ringShape(e.r0, e.r1, e.seg); owned.geos.add(e.geo);
    e.mat = cloneMat(M.marble); e.mat.vertexColors = true; e.mesh = new THREE.Mesh(e.geo, e.mat); e.mesh.userData.ring = rv.key;
    e.lift = 0; e.liftFrom = 0; e.liftTo = 0; e.sink = 0;
    // Ley-Linie je Ring auf dessen Höhe (Kern, Glimmen, senkrechter Übergang zum nächsten äußeren Ring)
    e.leyCore = new THREE.Mesh(G(new THREE.PlaneGeometry(1, 1)), leyLineMat); e.leyCore.geometry.rotateX(-Math.PI / 2); e.leyCore.renderOrder = 2;
    e.leyHalo = new THREE.Mesh(G(new THREE.PlaneGeometry(1, 1)), leyHaloMat); e.leyHalo.geometry.rotateX(-Math.PI / 2); e.leyHalo.renderOrder = 1;
    e.leyStep = new THREE.Mesh(G(new THREE.PlaneGeometry(1, 1)), leyLineMat); e.leyStep.renderOrder = 2;
    // weiche Kontaktkante am Fuß der höheren inneren Stufe, auf diesem Ring an der Innenkante
    e.contact = new THREE.Mesh(G(sectorGeo(e.r0, e.r0 + 4, 0, 360, TOP + .003, 128)), contactMat); e.contact.renderOrder = 1;
    e.glow = new THREE.Mesh(G(sectorGeo(e.r0 + .5, e.r1 - .5, -1, 1, TOP + .004)), bandMat); e.glow.renderOrder = 3;  // Band des gewählten Felds
    e.inkMat = inkMaterial(); e.ink = new THREE.Mesh(G(sectorGeo(e.r0, e.r1, -1, 1, TOP + .006, 48)), e.inkMat); e.ink.renderOrder = 4; e.ink.visible = false;
    e.lock = new THREE.Mesh(G(sectorGeo(e.r0, e.r1, 0, 360, TOP + .016, 128)), lockMat); e.lock.renderOrder = 1;
    e.mark = new THREE.Mesh(G(new THREE.CylinderGeometry(2.8 * TU, 2.8 * TU, .04, 20)), markThen);
    e.root.add(e.spin, e.lock, e.leyCore, e.leyHalo, e.leyStep, e.contact); e.spin.add(e.mesh, e.mark, e.glow, e.ink); ringsG.add(e.root);
    e.fresh = true; bakeRing(e); ringState(e); return e;
  }
  const swapGeo = (m, g) => { if (g !== m.geometry) { owned.geos.delete(m.geometry); m.geometry = g; owned.geos.add(g); } };
  function setRadii(e, r0, r1) {
    e.r0 = r0; e.r1 = r1; const g = ringShape(r0, r1, e.seg, e.geo); if (g !== e.geo) { owned.geos.delete(e.geo); e.geo = g; e.mesh.geometry = g; owned.geos.add(g); } ringState(e);
    if (S.focus && S.focus.key === 'ring:' + e.key) drawFocus();
  }
  function ringState(e) { // Glimmen, other, locked aus der Ansicht
    const rv = e.rv, n = rv.items.length, step = 360 / n;
    // wie SVG .tsec.on: Band über die ganze Ringbreite im gewählten Feld (dreht mit), Gravur dort violett
    const ac = rv.sel * step, ah = step / 2 - Math.min(step / 4, .9 / (e.r1 * DEG));
    swapGeo(e.glow, sectorGeo(e.r0 + .6, e.r1 - .6, ac - ah, ac + ah, TOP + .004, 24, e.glow.geometry));
    e.glow.material = S.side === 'now' ? bandMatNow : bandMat; e.glow.visible = e.opacity >= 1;
    const ir0 = e.r0 + 1.6, ir1 = e.r1 - 1.6, ih = step / 2 - Math.min(step / 4, 1.4 / (e.r1 * DEG)), nseg = 48;
    swapGeo(e.ink, sectorGeo(ir0, ir1, ac - ih, ac + ih, TOP + .006, nseg, e.ink.geometry));
    { const uv = e.ink.geometry.attributes.uv; for (let i = 0; i <= nseg; i++) { const u = (ac - ih + 2 * ih * i / nseg) / 360;
        uv.setXY(i * 2, u, (ir0 - e.r0) / (e.r1 - e.r0)); uv.setXY(i * 2 + 1, u, (ir1 - e.r0) / (e.r1 - e.r0)); } uv.needsUpdate = true; }
    const isNow = S.side === 'now'; e.inkMat.uniforms.ink.value.set(isNow ? '#2a2438' : '#4a2fb0'); e.inkMat.uniforms.glowK.value = isNow ? 0 : .3;
    e.ink.visible = e.opacity >= 1 && !!e.tex && !rv.locked;
    swapGeo(e.lock, sectorGeo(e.r0, e.r1, 0, 360, TOP + .016, 128, e.lock.geometry)); e.lock.visible = !!rv.locked && e.opacity >= 1;
    const hasOther = rv.prop && rv.other !== null && rv.other !== undefined;
    e.mark.visible = hasOther && e.opacity >= 1;
    if (hasOther) { const a = rv.other * step * DEG, r = (e.r1 - 4) * TU; e.mark.position.set(r * Math.sin(a), TOP + .005, -r * Math.cos(a)); }
    e.mark.material = S.side === 'now' ? markNow : markThen;
    // Ley-Abschnitt: r0 − 1 … r1 + 1 bei 12 Uhr, Übergang bei r1 + 1 nach unten um eine Stufe (nicht beim äußersten)
    const a0 = e.r0 - 1, a1 = e.r1 + 1, outermost = e.r1 >= S.outerR - .5;
    e.leyCore.scale.set(1.6 * TU, 1, (a1 - a0) * TU); e.leyCore.position.set(0, TOP + .002, -(a0 + a1) / 2 * TU);
    e.leyHalo.scale.set(6 * TU, 1, (a1 - a0) * TU); e.leyHalo.position.set(0, TOP + .001, -(a0 + a1) / 2 * TU);
    e.leyStep.visible = !outermost && STEP > 0; e.leyStep.scale.set(1.6 * TU, STEP, 1); e.leyStep.position.set(0, TOP + .002 - STEP / 2, -a1 * TU);
    const lm = S.side === 'now' ? leyLineMatNow : leyLineMat; e.leyCore.material = e.leyStep.material = lm;
    swapGeo(e.contact, sectorGeo(e.r0 + .05, e.r0 + 4.5, 0, 360, TOP + .003, 128, e.contact.geometry)); e.contact.visible = STEP > 0;
  }
  function setOpacity(e, o) {
    e.opacity = o; const tr = o < 1;
    if (e.mat.transparent !== tr) { e.mat.transparent = tr; e.mat.needsUpdate = true; }
    e.mat.opacity = o; e.glow.visible = o >= 1; e.leyCore.visible = e.leyHalo.visible = e.contact.visible = o >= 1;
    e.leyStep.visible = o >= 1 && STEP > 0 && e.r1 < S.outerR - .5; e.ink.visible = o >= 1 && !!e.tex && !e.rv.locked; e.mark.visible = o >= 1 && e.rv.prop && e.rv.other != null;
    if (e.lock) e.lock.visible = o >= 1 && !!e.rv.locked;
  }
  function disposeRing(e) {
    e.disposed = true; const qi = bakeQ.indexOf(e); if (qi >= 0) bakeQ.splice(qi, 1);
    ringsG.remove(e.root);
    for (const m of [e.mesh, e.glow, e.lock, e.mark, e.ink, e.leyCore, e.leyHalo, e.leyStep, e.contact]) { m.geometry.dispose(); owned.geos.delete(m.geometry); }
    e.inkMat.dispose(); owned.mats.delete(e.inkMat);
    if (e.tex) { freeTex(e.tex.color); freeTex(e.tex.height); } if (e.mat) { e.mat.dispose(); owned.mats.delete(e.mat); }
    S.leaving.delete(e); S.springs.delete(e);
  }
  const applyAngle = e => { e.spin.rotation.y = -(e.theta + e.offset) * DEG; };
  function aimRing(e, dur) { // Ring auf sel, kürzester Weg, mit Feder oder sofort
    const step = 360 / e.rv.items.length, want = nearest(-e.rv.sel * step, e.spring ? e.spring.to : e.theta);
    springTo(e, want, dur);
  }
  function springTo(e, want, dur) {
    if (!dur || S.reduce) { e.theta = want; e.spring = null; S.springs.delete(e); applyAngle(e); return; }
    if (e.spring && Math.abs(e.spring.to - want) < 1e-6 && !(now() - e.spring.t0 >= e.spring.T)) return;
    let v = 0; if (e.spring) { const [x, vv] = springAt(e.spring, now()); e.theta = x; v = vv; }
    if (Math.abs(want - e.theta) < 1e-4 && Math.abs(v) < 1e-3) { e.theta = want; e.spring = null; applyAngle(e); return; }
    e.spring = spring(e.theta, want, v, dur); S.springs.add(e); kick();
  }

  /* ---------- Staffel ---------- */
  const placeY = e => { e.root.position.y = e.lift + e.sink; };
  function setCenterLifts(rl, cl) {
    fx.radiusLift = rl; fx.centerLift = cl; fx.radiusG.position.y = rl; fx.centerG.position.y = cl;
    fx.pedestal.scale.y = Math.max(.001, fx.stoneBot + cl + .316 + .01);
  }
  function stagger(view, dur) { // innen höher; äußerster Ring auf 0
    const rs = view.rings.slice().sort((a, b) => b.r0 - a.r0), n = rs.length;
    rs.forEach((rv, i) => { const e = S.rings.get(rv.key); if (!e) return; e.liftFrom = e.lift; e.liftTo = i * STEP; if (!dur || e.fresh) { e.lift = e.liftFrom = e.liftTo; placeY(e); } e.fresh = false; });
    const rl = n * STEP, cl = (n + 1) * STEP;
    if (!dur || S.reduce) { S.liftT = null; setCenterLifts(rl, cl); for (const e of S.rings.values()) { e.lift = e.liftTo; placeY(e); } return; }
    S.liftT = { t0: now(), dur, rf: fx.radiusLift, rt: rl, cf: fx.centerLift, ct: cl }; kick();
  }
  function stepLifts(t) {
    const L = S.liftT; if (!L) return false; const p = clamp01((t - L.t0) / L.dur), q = EASE_OUT(p);
    for (const e of S.rings.values()) { e.lift = lerp(e.liftFrom, e.liftTo, q); placeY(e); }
    setCenterLifts(lerp(L.rf, L.rt, q), lerp(L.cf, L.ct, q));
    if (p >= 1) { S.liftT = null; S.dirtyProxies = true; if (S.focus) drawFocus(); return false; } return true;
  }

  /* ---------- Ansicht anwenden ---------- */
  function rebuildAll(view) {
    for (const e of [...S.rings.values(), ...S.leaving]) disposeRing(e); S.rings.clear();
    for (const rv of view.rings) S.rings.set(rv.key, makeRing(rv));
  }
  function syncInstant(view) {
    const keys = new Set(view.rings.map(r => r.key));
    for (const e of [...S.rings.values()]) if (!keys.has(e.key)) { disposeRing(e); S.rings.delete(e.key); }
    for (const rv of view.rings) {
      let e = S.rings.get(rv.key);
      if (!e) { S.rings.set(rv.key, makeRing(rv)); continue; }
      e.rv = rv; if (e.r0 !== rv.r0 || e.r1 !== rv.r1) setRadii(e, rv.r0, rv.r1);
      if (e.sig !== ringSig(rv) || e.bakedR[0] !== rv.r0 || e.bakedR[1] !== rv.r1) bakeRing(e);
      e.offset = 0; e.sink = 0; placeY(e); e.root.scale.setScalar(1); e.root.visible = true; if (e.opacity < 1) setOpacity(e, 1);
      ringState(e);
    }
  }
  function unfold(view, tracks) {
    const keys = new Set(view.rings.map(r => r.key)), D = DUR.unfold;
    for (const e of [...S.rings.values()]) if (!keys.has(e.key)) {
      S.rings.delete(e.key); S.leaving.add(e); setOpacity(e, .999);
      tracks.push({ start: 0, dur: .4, fn: p => setOpacity(e, Math.max(0, .999 * (1 - p))), end: () => disposeRing(e) });
    }
    for (const rv of view.rings) {
      let e = S.rings.get(rv.key);
      if (!e) { e = makeRing(rv); S.rings.set(rv.key, e); const ee = e; setOpacity(e, 0); e.offset = -40; e.root.scale.setScalar(.9); applyAngle(e);
        tracks.push({ start: 0, dur: D, fn: p => { const q = EASE_OVER(p); ee.offset = -40 * (1 - q); ee.root.scale.setScalar(.9 + .1 * q); setOpacity(ee, p >= 1 ? 1 : Math.min(.999, p / .73)); applyAngle(ee); },
          end: () => { setOpacity(ee, 1); ringState(ee); } });
        continue; }
      const from = [e.r0, e.r1], to = [rv.r0, rv.r1], ee = e; e.rv = rv;
      const rebake = e.sig !== ringSig(rv);
      if (from[0] !== to[0] || from[1] !== to[1] || rebake)
        tracks.push({ start: 0, dur: D, fn: p => { const q = EASE_OVER(p); setRadii(ee, lerp(from[0], to[0], q), lerp(from[1], to[1], q)); },
          end: () => { setRadii(ee, to[0], to[1]); if (ee.sig !== ringSig(ee.rv) || ee.bakedR[0] !== to[0] || ee.bakedR[1] !== to[1]) bakeRing(ee); } });
      ringState(e);
    }
    return D;
  }
  function reconfigure(view, tracks) {
    const out = [...S.rings.values()].filter(e => !KEEP_ON_RECONF.has(e.key)).sort((a, b) => a.r0 - b.r0);
    out.forEach((e, i) => {
      S.rings.delete(e.key); S.leaving.add(e); const dir = i % 2 ? -1 : 1, st = i * .04;
      if (e.spring) { e.theta = springAt(e.spring, now())[0]; e.spring = null; S.springs.delete(e); }
      setOpacity(e, .999);
      tracks.push({ start: st, dur: .45, fn: p => { const q = EASE_IN(p); e.offset = dir * 170 * q; e.sink = -.6 * q; placeY(e); e.root.scale.setScalar(1 - .1 * q); setOpacity(e, Math.max(0, .999 * (1 - p))); applyAngle(e); },
        end: () => disposeRing(e) });
    });
    const outEnd = out.length ? .45 + .04 * (out.length - 1) : 0;
    const inc = view.rings.filter(r => !KEEP_ON_RECONF.has(r.key)), start = outEnd + .1, RISE = .62;
    const stg = inc.length > 1 ? Math.max(0, Math.min(.12, (DUR.reconfigure - .05 - start - RISE) / (inc.length - 1))) : 0;
    inc.forEach((rv, j) => {
      const e = makeRing(rv); S.rings.set(rv.key, e); const dir = j % 2 ? 1 : -1;
      e.root.visible = false; setOpacity(e, 0); e.offset = dir * 170; e.sink = -.6; placeY(e); e.root.scale.setScalar(.9); applyAngle(e);
      tracks.push({ start: start + j * stg, dur: RISE, fn: p => { e.root.visible = true; const q = EASE_RISE(p), qe = EASE_OUT(p);
          e.offset = dir * 170 * (1 - q); e.sink = -.6 * (1 - qe); placeY(e); e.root.scale.setScalar(.9 + .1 * qe); setOpacity(e, p >= 1 ? 1 : Math.min(.999, p * 1.8)); applyAngle(e); },
        end: () => { e.root.visible = true; e.offset = 0; e.sink = 0; placeY(e); e.root.scale.setScalar(1); setOpacity(e, 1); applyAngle(e); ringState(e); } });
    });
    for (const rv of view.rings) if (KEEP_ON_RECONF.has(rv.key)) { // bleibende Ringe: Radien gleiten, Gravur neu, falls nötig
      let e = S.rings.get(rv.key); if (!e) { e = makeRing(rv); S.rings.set(rv.key, e); continue; }
      const from = [e.r0, e.r1], to = [rv.r0, rv.r1]; e.rv = rv;
      if (e.sig !== ringSig(rv)) bakeRing(e);
      if (from[0] !== to[0] || from[1] !== to[1])
        tracks.push({ start: .2, dur: 1.0, fn: p => { const q = EASE_OVER(p); setRadii(e, lerp(from[0], to[0], q), lerp(from[1], to[1], q)); },
          end: () => { setRadii(e, to[0], to[1]); bakeRing(e); } });
      ringState(e);
    }
    const last = inc.length ? start + (inc.length - 1) * stg + RISE : outEnd;
    return Math.min(DUR.reconfigure, Math.max(outEnd, last));
  }

  function setOuterR(r) {
    S.outerR = r; const len = (r + 2 - 76) * TU;
    fx.leyCore.position.z = fx.leyHalo.position.z = -76 * TU; fx.leyCore.scale.z = fx.leyHalo.scale.z = len;
    fx.gem.position.z = -(r + 3) * TU;
  }
  function applyState(view) {
    S.side = view.side; S.busy = !!view.busy;
    const isNow = view.side === 'now';
    fx.leyCore.material = isNow ? leyLineMatNow : leyLineMat;
    leyHaloMat.color.set(isNow ? 0x9d96b0 : 0x7b5cff); S.haloBase = isNow ? .25 : .35;
    fx.gem.material = isNow ? gemNowMat : M.leyGlow; fx.gemEdge.material = isNow ? gemEdgeNow : gemEdge;
    for (const e of S.rings.values()) ringState(e);
    // Mitte
    const c = view.center;
    fx.rim.material = c.spare ? rimOn : M.moonsilver;
    if (sigilMat.emissive) { sigilMat.emissive.set(c.spare ? 0x6a55c8 : 0x000000); sigilMat.emissiveIntensity = c.spare ? .45 : 0; }
    if (sigilMat.color && M.moonsilver.color) sigilMat.color.copy(M.moonsilver.color).multiplyScalar(c.spare ? 1 : .62);
    bakeRadius(c);
    fx.radSel.forEach((m, i) => { const v = (c.options[i] || {}).v; m.visible = !!c.area && v <= c.rad; m.material.opacity = v === c.rad ? .38 : .16;
      m.material.color.set(isNow ? 0x8d86a8 : 0x7b5cff); });
    fx.dim.visible = S.busy;
    // Inschriften
    inscription('name', view.plate.name, { font: 'name', sizeTU: 24, color: INK, y: .003, place: { cz: -334 }, sig: 'n' });
    inscription('force', view.force.label, { font: 'force', sizeTU: 24, color: 0xb08a2a, metal: .8, y: .003, place: { cz: 352 }, sig: 'f' });
    inscription('center', c.label, { font: 'center', sizeTU: 9.5, color: c.spare ? 0xefe9ff : 0x8d86a8, y: fx.stoneTop + .004, place: { cz: 34 }, sig: 'c' });
    const on = 0x5b43b8, onNow = 0x3a3150, off = 0xa39cb6;
    inscription('then', 'SHALL BE', { font: 'side', sizeTU: 10.5, color: view.side === 'then' ? on : off, y: fx.scaleTop + .004, place: { r: 290, a: -9.5 }, sig: 's' });
    inscription('now', 'AS IT IS', { font: 'side', sizeTU: 10.5, color: view.side === 'now' ? onNow : off, y: fx.scaleTop + .004, place: { r: 290, a: 9.5 }, sig: 's' });
    bakeScale(view.scale);
    S.dirtyProxies = true;
  }

  /* ---------- Animation ---------- */
  function emit(type, data) {
    if (dead) return;
    if (type !== 'anim' && S.busy) return;
    try { onEvent && onEvent(type, data); } catch (err) { console.warn('three: onEvent', err); }
  }
  function finishAnim(abort) {
    const a = S.anim; if (!a) return; S.anim = null; clearTimeout(a.timer);
    for (const t of a.tracks) if (!t.ended) { t.ended = true; t.fn(1); t.end && t.end(); }
    if (!abort) { for (const e of [...S.springs]) { if (e.spring) { e.theta = e.spring.to; e.spring = null; applyAngle(e); } S.springs.delete(e); }
      if (S.bead.spring) { S.bead.angle = S.bead.spring.to; S.bead.spring = null; fx.beadPivot.rotation.y = -S.bead.angle * DEG; } }
    if (S.outerTw) { setOuterR(S.outerTw.to); S.outerTw = null; }
    if (S.liftT && !abort) { S.liftT.t0 = -1e9; stepLifts(now()); }
    emit('anim', { change: a.change, done: true });
    invalidate();
  }
  function startAnim(change, dur, tracks) {
    const a = { change, t0: now(), dur, tracks };
    a.timer = setTimeout(() => { if (S.anim === a) finishAnim(false); }, dur * 1000 + 50); // Rückfall, wenn rAF ruht oder Bilder langsam sind
    S.anim = a; kick();
  }
  function step(t) {
    let active = false;
    for (const e of [...S.springs]) { if (!e.spring) { S.springs.delete(e); continue; }
      const [x, , done] = springAt(e.spring, t); e.theta = x; applyAngle(e); if (done) { e.spring = null; S.springs.delete(e); } else active = true; }
    if (S.bead.spring) { const [x, , done] = springAt(S.bead.spring, t); S.bead.angle = x; fx.beadPivot.rotation.y = -x * DEG; if (done) S.bead.spring = null; else active = true; }
    if (stepLifts(t)) active = true;
    if (stepParallax(t)) active = true;
    if (S.outerTw) { const p = clamp01((t - S.outerTw.t0) / S.outerTw.dur); setOuterR(lerp(S.outerTw.from, S.outerTw.to, EASE_OVER(p))); if (p >= 1) S.outerTw = null; else active = true; }
    const a = S.anim;
    if (a) { const el = t - a.t0;
      for (const tr of a.tracks) { if (tr.ended) continue; const p = clamp01((el - tr.start) / tr.dur);
        if (el >= tr.start) tr.fn(p); if (p >= 1) { tr.ended = true; tr.end && tr.end(); } }
      if (el >= a.dur && a.tracks.every(tr => tr.ended)) finishAnim(false); else active = true; }
    if (S.drag) active = true;
    pulse(t);
    return active;
  }
  function pulse(t) {
    if (S.freeze || S.restF || (!S.busy && now() - S.lastInput > IDLE_STOP)) t = 0;
    let f = 1;
    if (S.busy) f = .225 + .125 * Math.cos(2 * Math.PI * t / .5);
    else if (!S.reduce) f = 1 - .25 * (.5 - .5 * Math.cos(2 * Math.PI * t / 3.2));
    leyLineMat.opacity = leyLineMatNow.opacity = f; leyHaloMat.opacity = (S.haloBase || .35) * f; S.lastF = f;
  }
  // Leerlauf: höchstens 4 Bilder je Sekunde und nur, wenn sich die Helligkeit merklich ändert; nicht im Hintergrund,
  // nicht bei reduceMotion; 20 s nach der letzten Eingabe ruht das Pulsieren (Linie voll) bis zur nächsten Eingabe.
  let pulseTimer = 0;
  const IDLE_STOP = 20;
  function pulseLoop() {
    clearTimeout(pulseTimer); if (dead) return;
    pulseTimer = setTimeout(pulseLoop, S.busy ? 60 : 250);
    if (S.raf || document.hidden || !isReady) return;
    const t = now(), sleeping = !S.busy && (S.reduce || t - S.lastInput > IDLE_STOP);
    const before = S.lastF;
    if (sleeping) { if (before === 1) return; S.restF = true; }
    pulse(sleeping ? 0 : t); S.restF = false;
    if (before !== undefined && Math.abs(S.lastF - before) < .02) return;
    render();
  }
  S.lastInput = now();
  const touch = () => { const idle = now() - S.lastInput > IDLE_STOP; S.lastInput = now(); if (idle) pulseLoop(); };
  function kick() { if (!S.raf && !dead) S.raf = requestAnimationFrame(frame); }
  function invalidate() { kick(); }
  function frame() { S.raf = 0; if (dead) return; const active = step(now()); render(); if (active) kick(); }
  function render() {
    if (S.dirtyProxies) layoutProxies();
    renderer.render(scene, camera);
  }

  /* ---------- show ---------- */
  function show(view, change = 'init') {
    if (dead || !view) return;
    if (!isReady) { S.pending = [view, change]; return; }
    S.lastInput = now();
    const sameKeys = S.view && S.view.rings.map(r => r.key).join() === view.rings.map(r => r.key).join();
    if (change === 'state' && S.anim && sameKeys) return showStateDuringAnim(view);
    if (S.anim) finishAnim(true);
    const prev = S.view; S.view = view; S.reduce = !!view.reduceMotion;
    const animated = !S.reduce && change !== 'init' && change !== 'state' && !!prev;
    if (S.drag && !view.rings.some(r => r.key === S.drag.key)) cancelDrag();
    S.side = view.side; // Farben vor dem Aufbau neuer Ringe
    const tracks = []; let dur = 0;
    if (!prev) { S.syncBake = true; try { rebuildAll(view); } finally { S.syncBake = false; } }
    else if (animated && change === 'reconfigure') dur = reconfigure(view, tracks);
    else if (animated && change === 'unfold') dur = unfold(view, tracks);
    else { for (const e of [...S.leaving]) disposeRing(e); syncInstant(view); }
    stagger(view, !animated ? 0 : change === 'reconfigure' ? 1.0 : change === 'unfold' ? DUR.unfold : 0);
    // Winkel
    const rdur = !animated ? 0 : change === 'side' ? DUR.side : change === 'unfold' ? DUR.unfold : DUR.select;
    for (const e of S.rings.values()) {
      if (S.drag && S.drag.key === e.key) continue;
      if (change === 'init' || !prev) { const st = 360 / e.rv.items.length; e.theta = -e.rv.sel * st; e.spring = null; applyAngle(e); continue; }
      aimRing(e, rdur);
    }
    // Perle
    const ba = view.force.angle;
    if (animated && Math.abs(ba - (S.bead.spring ? S.bead.spring.to : S.bead.angle)) > 1e-3) {
      let v = 0; if (S.bead.spring) { const [x, vv] = springAt(S.bead.spring, now()); S.bead.angle = x; v = vv; }
      S.bead.spring = spring(S.bead.angle, ba, v, DUR.bead); dur = Math.max(dur, DUR.bead);
    } else if (!animated || !S.bead.spring) { S.bead.angle = ba; S.bead.spring = null; fx.beadPivot.rotation.y = -ba * DEG; }
    // Ley-Linie
    if (animated && view.outerR !== S.outerR) S.outerTw = { from: S.outerR, to: view.outerR, t0: now(), dur: change === 'reconfigure' ? Math.min(1.2, dur || 1.2) : DUR.unfold };
    else { S.outerTw = null; setOuterR(view.outerR); }
    applyState(view);
    updateProxies(view);
    if (animated) startAnim(change, Math.max(dur, change === 'side' ? DUR.side : change === 'unfold' ? DUR.unfold : change === 'select' ? DUR.select : 0), tracks);
    else if (change !== 'init' && change !== 'state') Promise.resolve().then(() => emit('anim', { change, done: true }));
    if (S.focus) drawFocus();
    invalidate(); if (!S.raf) render();
  }

  // state während einer Bewegung: Werte setzen, Bewegung läuft weiter (A: state bricht nicht ab)
  function showStateDuringAnim(view) {
    S.view = view; S.reduce = !!view.reduceMotion; S.side = view.side;
    for (const rv of view.rings) { const e = S.rings.get(rv.key); if (!e) continue; e.rv = rv;
      if (e.sig !== ringSig(rv)) bakeRing(e);
      if (!(S.drag && S.drag.key === e.key)) aimRing(e, e.spring ? Math.max(.05, e.spring.T - (now() - e.spring.t0)) : 0); }
    if (Math.abs(view.force.angle - (S.bead.spring ? S.bead.spring.to : S.bead.angle)) > 1e-3) { S.bead.angle = view.force.angle; S.bead.spring = null; fx.beadPivot.rotation.y = -S.bead.angle * DEG; }
    if (!S.outerTw && view.outerR !== S.outerR) setOuterR(view.outerR);
    applyState(view); updateProxies(view); if (S.focus) drawFocus(); invalidate();
  }

  /* ---------- Kamera ---------- */
  function poseCamera(dt = 0, dy = 0) { // Grundlage plus Parallaxe; Projektion bleibt die der Grundlage
    const t = CAM.tilt + dt, d = CAM.dist;
    camera.position.set(d * Math.sin(t) * Math.sin(dy), d * Math.cos(t), d * Math.sin(t) * Math.cos(dy));
    camera.up.set(-Math.sin(dy), 0, -Math.cos(dy)); camera.lookAt(0, 0, 0); camera.updateMatrixWorld(true);
  }
  function fitCamera() {
    const t = CAM.tilt, d = CAM.dist;
    poseCamera(0, 0);
    const box = new THREE.Box3().setFromObject(fixed), inv = camera.matrixWorldInverse, v = new THREE.Vector3();
    let l = Infinity, r = -Infinity, b = Infinity, tp = -Infinity;
    for (const x of [box.min.x, box.max.x]) for (const y of [box.min.y, Math.max(box.max.y, 0)]) for (const z of [box.min.z, box.max.z]) {
      v.set(x, y, z).applyMatrix4(inv); const tx = v.x / -v.z, ty = v.y / -v.z; l = Math.min(l, tx); r = Math.max(r, tx); b = Math.min(b, ty); tp = Math.max(tp, ty); }
    const s = Math.max(r - l, tp - b) / 2 * 1.07, cx = (l + r) / 2, cy = (b + tp) / 2, n = Math.max(2, d - 40), f = d + 40;
    camera.near = n; camera.far = f;
    camera.projectionMatrix.makePerspective((cx - s) * n, (cx + s) * n, (cy + s) * n, (cy - s) * n, n, f);
    camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
    poseCamera(PAR.y, PAR.x);
  }
  let cssW = 0;
  function resize() {
    const w = Math.round(layerEl.clientWidth || wrap.clientWidth); if (!w || w === cssW) return; cssW = w;
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1)); renderer.setSize(w, w, false);
    S.dirtyProxies = true; if (isReady) { invalidate(); render(); }
  }
  const ro = new ResizeObserver(resize); ro.observe(layerEl);

  /* Projektion: Punkt (Radius TU, Winkel Grad, Höhe cm) → CSS-px in der Leinwand */
  const pv = new THREE.Vector3();
  function project(rTU, aDeg, y) { pv.set(rTU * TU * Math.sin(aDeg * DEG), y, -rTU * TU * Math.cos(aDeg * DEG)).project(camera);
    return [(pv.x + 1) / 2 * cssW, (1 - pv.y) / 2 * cssW]; }
  function projectXZ(xTU, zTU, y) { pv.set(xTU * TU, y, zTU * TU).project(camera); return [(pv.x + 1) / 2 * cssW, (1 - pv.y) / 2 * cssW]; }

  /* ---------- Maus-Parallaxe ---------- */
  let parLast = 0;
  function stepParallax(t) {
    const dt = Math.min(.3, Math.max(0, t - (parLast || t))); parLast = t;
    if (!PAR.moving) return false;
    const k = 1 - Math.exp(-dt / PAR.tau);
    PAR.x += (PAR.tx - PAR.x) * k; PAR.y += (PAR.ty - PAR.y) * k;
    if (Math.abs(PAR.tx - PAR.x) < 1e-4 && Math.abs(PAR.ty - PAR.y) < 1e-4) { PAR.x = PAR.tx; PAR.y = PAR.ty; PAR.moving = false; S.dirtyProxies = true; }
    poseCamera(PAR.y, PAR.x); return PAR.moving;
  }
  function parallaxTo(nx, ny) { // nx, ny in −1 … 1 relativ zur Leinwandmitte
    const tx = nx * PAR.yaw, ty = ny * PAR.tilt;
    if (Math.abs(tx - PAR.tx) < 1e-5 && Math.abs(ty - PAR.ty) < 1e-5) return;
    PAR.tx = tx; PAR.ty = ty; if (!PAR.moving) { PAR.moving = true; parLast = now(); } kick();
  }
  function onParallax(ev) {
    if (ev.pointerType !== 'mouse' || S.drag || S.reduce || !isReady) return;
    const rc = canvas.getBoundingClientRect(), nx = (ev.clientX - rc.left) / rc.width * 2 - 1, ny = (ev.clientY - rc.top) / rc.height * 2 - 1;
    parallaxTo(Math.max(-1, Math.min(1, nx)), Math.max(-1, Math.min(1, ny)));
  }

  /* ---------- Zeiger ---------- */
  const ray = new THREE.Raycaster(), plane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), hitV = new THREE.Vector3(), ndc = new THREE.Vector2();
  function polarAt(ev, h = TOP) {
    const rc = canvas.getBoundingClientRect(); ndc.set((ev.clientX - rc.left) / rc.width * 2 - 1, -((ev.clientY - rc.top) / rc.height * 2 - 1));
    ray.setFromCamera(ndc, camera); plane.constant = -h; if (!ray.ray.intersectPlane(plane, hitV)) return null;
    const x = hitV.x / TU, z = hitV.z / TU; return { r: Math.hypot(x, z), a: Math.atan2(x, -z) / DEG, x, z, dist: ray.ray.origin.distanceTo(hitV) };
  }
  // Treffer: jede Fläche gegen ihre eigene Höhe prüfen (Staffel); die zur Kamera nächste gültige gewinnt
  function pick(ev) {
    const v = S.view; if (!v) return null;
    const cands = [];
    const test = (h, fn) => { const p = polarAt(ev, h); if (!p) return; const hit = fn(p); if (hit) { hit.p = p; hit.dist = p.dist; cands.push(hit); } };
    const R = S.outerR, gy = fx.gem.position.y + .15;
    test(gy, p => Math.abs(p.x) <= 10 && p.r >= R - 9 && p.r <= R + 13 ? { type: 'gem' } : null);
    for (const e of S.rings.values()) test(TOP + e.lift + e.sink, p => p.r >= e.r0 - 1 && p.r <= e.r1 + 1 ? (e.rv.locked ? { type: 'locked' } : { type: 'ring', e, h: TOP + e.lift }) : null);
    test(fx.stoneTop + fx.centerLift, p => p.r <= 53 ? { type: 'center' } : null);
    test(TOP + fx.radiusLift, p => p.r >= 55 && p.r <= 75 && v.center.area ? { type: 'radius', i: ((Math.round(p.a / 90) % 4) + 4) % 4 } : null);
    test(fx.scaleTop, p => p.r >= 278 && p.r <= 302 ? (p.a >= -19 && p.a <= -1 ? { type: 'word', side: 'then' } : p.a >= 1 && p.a <= 19 ? { type: 'word', side: 'now' } : null) : null);
    if (!cands.length) return null;
    cands.sort((a, b) => a.dist - b.dist); return cands[0];
  }
  function onDown(ev) {
    if (ev.pointerType === 'mouse' && !S.reduce) { PAR.tx = PAR.x; PAR.ty = PAR.y; PAR.moving = false; } // beim Ziehen steht die Kamera
    if (dead || !S.view || S.busy || (ev.pointerType === 'mouse' && ev.button !== 0)) return;
    const h = pick(ev); if (!h || h.type === 'locked') return;
    ev.preventDefault(); try { canvas.setPointerCapture(ev.pointerId); } catch (e) {}
    if (h.type === 'ring') {
      const e = h.e; if (e.spring) { const [x] = springAt(e.spring, now()); e.theta = x; e.spring = null; S.springs.delete(e); }
      S.drag = { key: e.key, e, h: h.h, id: ev.pointerId, aPrev: h.p.a, total: 0, moved: 0, th0: e.theta, last: Math.round(-e.theta / (360 / e.rv.items.length)), tapA: h.p.a };
      canvas.style.cursor = 'grabbing'; kick();
    } else S.press = { h, id: ev.pointerId };
  }
  function onMove(ev) {
    const d = S.drag;
    if (d && ev.pointerId === d.id) {
      const p = polarAt(ev, d.h); if (!p) return; if (p.r < 2) return;
      const dd = wrap180(p.a - d.aPrev); d.aPrev = p.a; d.total += dd; d.moved = Math.max(d.moved, Math.abs(d.total));
      const e = d.e, st = 360 / e.rv.items.length; e.theta = d.th0 + d.total; applyAngle(e);
      const k = Math.round(-e.theta / st); if (k !== d.last) { d.last = k; if (d.moved >= 3) emit('detent', { key: e.key, hi: false }); }
      kick(); return;
    }
    if (!S.press && ev.pointerType === 'mouse') { const h = S.busy ? null : pick(ev);
      canvas.style.cursor = !h || h.type === 'locked' ? '' : h.type === 'ring' ? 'grab' : 'pointer'; }
  }
  function onUp(ev, cancel) {
    const d = S.drag;
    if (d && ev.pointerId === d.id) {
      S.drag = null; canvas.style.cursor = ''; const e = d.e, n = e.rv.items.length, st = 360 / n;
      if (cancel || dead) { aimRing(e, DUR.select); return; }
      if (d.moved < 3) { // Antippen: das Feld unter dem Zeiger
        const k = (((Math.round((d.tapA - d.th0) / st)) % n) + n) % n;
        springTo(e, d.th0, DUR.select); emit('ring', { key: e.key, k, via: 'tap' });
      } else {
        const kr = Math.round(-e.theta / st); springTo(e, -kr * st, DUR.select);
        emit('detent', { key: e.key, hi: true }); emit('ring', { key: e.key, k: ((kr % n) + n) % n, via: 'drag' });
      }
      kick(); return;
    }
    const p = S.press; if (!p || p.id !== ev.pointerId) return; S.press = null; if (cancel) return;
    const h = pick(ev); if (!h || h.type !== p.h.type || (h.type === 'radius' && h.i !== p.h.i) || (h.type === 'word' && h.side !== p.h.side)) return;
    if (h.type === 'center') emit('center', {});
    else if (h.type === 'radius') emit('radius', { v: S.view.center.options[h.i].v });
    else if (h.type === 'word') emit('side', { side: h.side });
    else if (h.type === 'gem') emit('side', {});
  }
  function cancelDrag() { const d = S.drag; if (!d) return; S.drag = null; try { canvas.releasePointerCapture(d.id); } catch (e) {} }
  const L = [
    [canvas, 'pointerdown', onDown], [canvas, 'pointermove', onMove], [canvas, 'pointerup', e => onUp(e, false)],
    [canvas, 'pointercancel', e => onUp(e, true)], [canvas, 'lostpointercapture', e => { if (S.drag && S.drag.id === e.pointerId) onUp(e, false); }],
    [canvas, 'contextmenu', e => { if (S.drag) e.preventDefault(); }],
    [canvas, 'webglcontextlost', e => { e.preventDefault(); console.warn('three: WebGL-Kontext verloren'); }],
    [canvas, 'webglcontextrestored', () => { if (!S.view) return; scaleSig = radSig = ''; for (const k of Object.keys(S.texts)) { S.texts[k].str = null; }
      for (const e of S.rings.values()) bakeRing(e); applyState(S.view); invalidate(); }],
    [document, 'visibilitychange', () => { if (!document.hidden) invalidate(); }],
    [canvas, 'pointermove', onParallax], [canvas, 'pointerleave', () => parallaxTo(0, 0)],
    [wrap, 'pointerdown', () => touch()], [wrap, 'pointermove', () => touch()], [wrap, 'keydown', () => touch()], [wrap, 'wheel', () => touch(), { passive: true }],
  ];
  for (const [t, n, f, o] of L) t.addEventListener(n, f, o);

  /* ---------- Tastatur und aria: Stellvertreter ---------- */
  const proxies = new Map();
  function proxy(id, role, onKey) {
    let el = proxies.get(id);
    if (!el) { el = document.createElement('div'); el.className = 'ley3-proxy'; el.tabIndex = 0; el.dataset.ley = id;
      el.addEventListener('keydown', ev => onKey(ev, el)); el.addEventListener('focus', () => { S.focus = { key: id, visible: el.matches(':focus-visible') }; drawFocus(); invalidate(); });
      el.addEventListener('blur', () => { if (S.focus && S.focus.key === id) { S.focus = null; drawFocus(); invalidate(); } });
      proxies.set(id, el); }
    el.setAttribute('role', role); el._seen = true; return el;
  }
  const isAct = ev => ev.key === 'Enter' || ev.key === ' ' || ev.key === 'Spacebar';
  function updateProxies(view) {
    for (const el of proxies.values()) el._seen = false;
    const order = [];
    for (const rv of view.rings) { if (rv.locked) continue;
      const el = proxy('ring:' + rv.key, 'slider', (ev) => {
        if (S.busy) return; const d = ev.key === 'ArrowRight' || ev.key === 'ArrowDown' ? 1 : ev.key === 'ArrowLeft' || ev.key === 'ArrowUp' ? -1 : 0; if (!d) return;
        ev.preventDefault(); const cur = S.view.rings.find(r => r.key === rv.key); if (!cur) return; const n = cur.items.length, k = ((cur.sel + d) % n + n) % n;
        const e = S.rings.get(rv.key); if (e) { const st = 360 / n; springTo(e, (e.spring ? e.spring.to : e.theta) - d * st, DUR.select); }
        emit('ring', { key: rv.key, k, via: 'key' }); });
      el.dataset.ring = rv.key; el.setAttribute('aria-label', rv.label); el.setAttribute('aria-valuemin', 0); el.setAttribute('aria-valuemax', rv.items.length - 1);
      el.setAttribute('aria-valuenow', rv.sel); el.setAttribute('aria-valuetext', (rv.items[rv.sel] || {}).name || ''); order.push(el); }
    const c = view.center;
    const ce = proxy('center', 'switch', ev => { if (!S.busy && isAct(ev)) { ev.preventDefault(); emit('center', {}); } });
    ce.dataset.tsp = ''; ce.setAttribute('aria-label', 'spare myself'); ce.setAttribute('aria-checked', String(!!c.spare)); order.push(ce);
    if (c.area) c.options.forEach((o, i) => { const el = proxy('radius:' + i, 'radio', ev => { if (!S.busy && isAct(ev)) { ev.preventDefault(); emit('radius', { v: S.view.center.options[i].v }); } });
      el.dataset.trad = o.v; el.setAttribute('aria-label', 'radius ' + o.label); el.setAttribute('aria-checked', String(o.v === c.rad)); order.push(el); });
    for (const [side, word] of [['then', 'SHALL BE'], ['now', 'AS IT IS']]) {
      const el = proxy('word:' + side, 'radio', ev => { if (!S.busy && isAct(ev)) { ev.preventDefault(); emit('side', { side }); } });
      el.dataset.tside = side; el.setAttribute('aria-label', word); el.setAttribute('aria-checked', String(view.side === side)); order.push(el); }
    const g = proxy('gem', 'switch', ev => { if (!S.busy && isAct(ev)) { ev.preventDefault(); emit('side', {}); } });
    g.dataset.tsidetoggle = ''; g.setAttribute('aria-label', 'what the rings set: shall be or as it is'); g.setAttribute('aria-checked', String(view.side === 'then')); order.push(g);
    for (const [id, el] of [...proxies]) if (!el._seen) { if (document.activeElement === el) el.blur(); el.remove(); proxies.delete(id); }
    for (const el of order) { if (S.busy) el.setAttribute('aria-disabled', 'true'); else el.removeAttribute('aria-disabled'); }
    // Reihenfolge im DOM = Tab-Reihenfolge; vorhandene Elemente bleiben (Fokus bleibt)
    let ref = proxyLayer.firstChild;
    for (const el of order) { if (el !== ref) proxyLayer.insertBefore(el, ref); ref = el.nextSibling; }
    S.dirtyProxies = true;
  }
  function boxOf(pts) { let l = Infinity, t = Infinity, r = -Infinity, b = -Infinity; for (const [x, y] of pts) { l = Math.min(l, x); r = Math.max(r, x); t = Math.min(t, y); b = Math.max(b, y); } return [l, t, r - l, b - t]; }
  function layoutProxies() {
    S.dirtyProxies = false; if (!cssW || !S.view) return;
    for (const [id, el] of proxies) {
      let pts;
      if (id.startsWith('ring:')) { const e = S.rings.get(id.slice(5)); if (!e) continue; const h = 180 / e.rv.items.length;
        const y = TOP + e.lift; pts = [project(e.r0, -h, y), project(e.r0, h, y), project(e.r1, -h, y), project(e.r1, h, y), project(e.r1, 0, y)]; }
      else if (id === 'center') { const y = fx.stoneTop + fx.centerLift; pts = [project(52, 0, y), project(52, 90, y), project(52, 180, y), project(52, 270, y)]; }
      else if (id.startsWith('radius:')) { const i = +id.slice(7), y = TOP + fx.radiusLift; pts = [project(56, i * 90 - 40, y), project(74, i * 90 - 40, y), project(56, i * 90 + 40, y), project(74, i * 90 + 40, y), project(74, i * 90, y)]; }
      else if (id.startsWith('word:')) { const s = id === 'word:then' ? -1 : 1, y = fx.scaleTop; pts = [project(281, s * 2, y), project(296, s * 2, y), project(281, s * 17, y), project(296, s * 17, y)]; }
      else if (id === 'gem') pts = [projectXZ(-9, -(S.outerR + 12), fx.gem.position.y), projectXZ(9, -(S.outerR - 8), fx.gem.position.y)];
      if (!pts) continue; const [x, y, w, h] = boxOf(pts);
      el.style.cssText = `left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${Math.max(1, w).toFixed(1)}px;height:${Math.max(1, h).toFixed(1)}px;`;
    }
  }
  function drawFocus() {
    const g = fx.focus; if (!g) return;
    g.children.forEach(m => { m.geometry.dispose(); owned.geos.delete(m.geometry); }); g.clear();
    const f = S.focus; if (!f || !f.visible) { invalidate(); return; }
    const band = (r0, r1, a0, a1, y) => g.add(new THREE.Mesh(G(sectorGeo(r0, r1, a0, a1, y, Math.max(8, Math.round((a1 - a0) / 2)))), focusMat));
    if (f.key.startsWith('ring:')) { const e = S.rings.get(f.key.slice(5)); if (e) { band(e.r1 + .1, e.r1 + 1.5, 0, 360, TOP + e.liftTo + .03); band(e.r0 - 1.5, e.r0 - .1, 0, 360, TOP + e.liftTo + .03); } }
    else if (f.key === 'center') band(52.5, 54.5, 0, 360, fx.stoneTop + fx.centerLift + .05);
    else if (f.key.startsWith('radius:')) { const i = +f.key.slice(7), y = fx.radiusTop + fx.radiusLift + .03; band(73, 75, i * 90 - 42, i * 90 + 42, y); band(55, 57, i * 90 - 42, i * 90 + 42, y); }
    else if (f.key.startsWith('word:')) { const s = f.key === 'word:then' ? -1 : 1; band(279, 280.6, s > 0 ? 2 : -17, s > 0 ? 17 : -2, fx.scaleTop + .02); }
    else if (f.key === 'gem') band(S.outerR + 14, S.outerR + 16, -4, 4, fx.gem.position.y + .02);
    g.children.forEach(m => { m.renderOrder = 3; });
    invalidate();
  }

  /* ---------- Start ---------- */
  const ready = (async () => {
    const mods = await loadModules();
    if (dead) throw new Error('zerstört');
    if (mods.engrave && typeof mods.engrave.ring === 'function') {
      E = mods.engrave;
      try { await Promise.race([E.ready(), new Promise(r => setTimeout(r, 6500))]); } catch (e) { console.warn('three: engrave.ready', e); }
    } else { fallbacks.push('engrave.js (eigene Canvas-Gravur)'); try { await document.fonts.ready; } catch (e) {} }
    if (mods.materials && typeof mods.materials.create === 'function') {
      // Phase 2 (Orchestrator): Ds Material lädt seine Texturen asynchron und liefert dafür M.ready
      M = mods.materials.create(THREE, renderer, MAT_VARIANT, MAT_OPTS);
      if (M && M.ready) { try { await M.ready; } catch (e) { console.warn('three: materials.ready', e); } }
    }
    else { M = fallbackMaterials(renderer); fallbacks.push('materials.js (MeshStandardMaterial)'); }
    if (!M.envMap && !M._fallback) { const fb = fallbackMaterials(renderer); M.envMap = fb.envMap; }
    scene.environment = M.envMap || null;
    renderer.toneMapping = M.toneMapping !== undefined ? M.toneMapping : THREE.NeutralToneMapping;
    // Phase 3: Neutral statt ACES. ACES drückt Weiß auf etwa 224, der Gravurkontrast blieb darum unter 7:1;
    // Neutral hält den Marmor nahe am SVG-Weiß (gemessen: Inschriften an Achsen 10,7:1, Diagonalen 9,2:1). ?tm=aces zum Vergleich.
    if (QP.get('tm') !== 'aces') renderer.toneMapping = THREE.NeutralToneMapping;
    // Phase 3: etwas heller belichtet, damit Marmorgrund und Ringe nahe am SVG-Weiß liegen (Gravurkontrast)
    renderer.toneMappingExposure = (M.toneMappingExposure !== undefined ? M.toneMappingExposure : 1) * EXPOSURE_K;
    if (Array.isArray(M.lights)) M.lights.forEach(l => scene.add(l));
    else { // Hauptlicht von links oben, etwa 38° hoch: Seitenwände und Fasen der Staffel lesen sich
      const dl = new THREE.DirectionalLight(0xffffff, 1.5); dl.position.set(-60, 50, -35); scene.add(dl, dl.target); }
    const pp = mods.profile && (mods.profile.pointsAnchored || mods.profile.points);
    if (Array.isArray(pp) && pp.length >= 3) { PROF = mods.profile; TOP = +PROF.topY || Math.max(...pp.map(p => p[p.length - 1])); }
    else fallbacks.push('tab_ringprofil.json (eigenes Profil mit Fase)');
    if (mods.ringMod && typeof mods.ringMod.ringArrays === 'function' && PROF.pointsAnchored) RING = mods.ringMod;
    else fallbacks.push('tab_ringprofil.mjs (eigener Drehkörper)');
    makeOwnMaterials();
    buildFixed(mods.gltf);
    fitCamera();
    resize();
    isReady = true;
    if (fallbacks.length) console.info('three: Rückfälle aktiv:', fallbacks.join('; '));
    pulseLoop();
    if (S.pending) { const [v, c] = S.pending; S.pending = null; show(v, c); }
  })();
  ready.catch(() => {});

  function destroy() {
    if (dead) return;
    if (S.anim) finishAnim(true);
    dead = true; cancelAnimationFrame(S.raf); clearTimeout(pulseTimer); clearTimeout(bakeTimer); bakeQ.length = 0; ro.disconnect();
    for (const [t, n, f] of L) t.removeEventListener(n, f);
    for (const e of [...S.rings.values(), ...S.leaving]) disposeRing(e); S.rings.clear();
    for (const k of Object.keys(S.texts)) { const t = S.texts[k]; freeTex(t.tex.color); freeTex(t.tex.height); }
    scene.traverse(o => { if (o.geometry) o.geometry.dispose(); });
    for (const g of owned.geos) g.dispose(); for (const m of owned.mats) m.dispose(); for (const t of [...owned.texs]) freeTex(t);
    if (M) { for (const k of ['marble', 'moonsilver', 'inlay', 'gold', 'leyGlow', 'leyGlowNow', 'selectGlow']) M[k] && M[k].dispose && M[k].dispose(); M.envMap && M.envMap.dispose(); }
    renderer.dispose(); try { renderer.forceContextLoss(); } catch (e) {}
    proxies.clear(); layerEl.replaceChildren(); releaseStyle();
  }

  const api = { ready, show, destroy };
  // Nur für Tests (three-test.html), kein Teil des Vertrags
  Object.defineProperty(api, '_debug', { enumerable: false, value: {
    THREE, renderer, scene, camera, project, projectXZ, get state() { return S; }, get fallbacks() { return fallbacks.slice(); },
    get cssW() { return cssW; }, get top() { return TOP; }, get texBytes() { return texBytes; }, pxPerTU: PX_PER_TU, maxW: MAX_W,
    parallax(nx, ny) { parallaxTo(nx, ny); }, get par() { return { ...PAR }; },
    freezePulse(on = true) { S.freeze = on; invalidate(); },
    setTilt(deg) { CAM.tilt = deg * DEG; fitCamera(); S.dirtyProxies = true; invalidate(); },
    setCam(tiltDeg, fovDeg) { CAM.tilt = tiltDeg * DEG; CAM.dist = 20 / Math.tan(fovDeg / 2 * DEG); fitCamera(); S.dirtyProxies = true; invalidate(); },
  } });
  return api;
}

/* gemeinsames CSS (Vertrag 4: setzt der Renderer selbst) */
let styleRefs = 0, styleEl = null;
function ensureStyle() {
  styleRefs++; if (styleEl) return;
  styleEl = document.createElement('style'); styleEl.dataset.ley = 'three';
  styleEl.textContent = '.ley3-proxy{position:absolute;opacity:0;outline:none;pointer-events:none;overflow:hidden}';
  document.head.appendChild(styleEl);
}
function releaseStyle() { if (--styleRefs <= 0 && styleEl) { styleEl.remove(); styleEl = null; styleRefs = 0; } }

window.LeyRenderers = window.LeyRenderers || {};
window.LeyRenderers.three = (layerEl, opts) => createThree(layerEl, opts || {});
window.dispatchEvent(new Event('ley-three-ready'));
