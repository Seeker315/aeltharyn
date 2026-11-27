// Lookdev-Szene für materials.js (Agent D). Kein fremder Code außer three.
// URL: ?v=a|b|c &veins=weak|mid|strong &marble=proc|cc0 &cam=top|close &tm=agx|aces|neutral &side=then|now &shot=1
import * as THREE from 'three';
import { create } from '../src/materials.js';

const q = new URLSearchParams(location.search);
const P = {
  v: q.get('v') || 'a', veins: q.get('veins') || 'mid', marble: q.get('marble') || 'proc',
  cam: q.get('cam') || 'top', tm: q.get('tm') || 'aces', side: q.get('side') || 'then',
};
if (q.get('shot')) document.body.classList.add('shot');
for (const k of Object.keys(P)) {
  const el = document.getElementById(k);
  if (!el) continue;
  el.value = P[k];
  el.onchange = () => { q.set(k, el.value); location.search = q.toString(); };
}

const CM = 1 / 19;                // 1 TU in cm
const t0 = performance.now();
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.setSize(innerWidth, innerHeight, false);
renderer.outputColorSpace = THREE.SRGBColorSpace;

const envRotation = q.get('env') ? q.get('env').split(',').map(Number) : undefined;
const M = create(THREE, renderer, P.v, { veins: P.veins, marble: P.marble, toneMapping: P.tm, envRotation });
renderer.toneMapping = M.toneMapping;
renderer.toneMappingExposure = M.toneMappingExposure;
const scene = new THREE.Scene();
scene.environment = M.envMap;
scene.environmentIntensity = M.environmentIntensity;

const view = (await (await fetch('../src/fixtures.json')).json())[0];

// ---------- Geometrie-Helfer ----------
// Lathe mit harten Kanten zwischen Profilabschnitten; uv: u 0..1 = 0..360° im Uhrzeigersinn ab 12 Uhr (−Z),
// v = (r − rIn)/(rOut − rIn) aus dem Radius (0 innen, 1 außen), wie Vertrag 8.
function lathe(profile, rIn, rOut, segs = 384) {
  const pos = [], nrm = [], uv = [], idx = [];
  for (let s = 0; s < profile.length - 1; s++) {
    const [r1, y1] = profile[s], [r2, y2] = profile[s + 1];
    const dr = r2 - r1, dy = y2 - y1, L = Math.hypot(dr, dy) || 1;
    const nr = -dy / L, ny = dr / L;                // Profil innen unten → oben → außen unten: Normale nach außen
    const base = pos.length / 3;
    for (let i = 0; i <= segs; i++) {
      const u = i / segs, a = u * Math.PI * 2;      // Winkel im Uhrzeigersinn ab 12 Uhr
      const sx = Math.sin(a), sz = -Math.cos(a);
      for (const [r, y] of [[r1, y1], [r2, y2]]) {
        pos.push(r * sx, y, r * sz);
        nrm.push(nr * sx, ny, nr * sz);
        uv.push(u, THREE.MathUtils.clamp((r - rIn) / (rOut - rIn), 0, 1));
      }
    }
    for (let i = 0; i < segs; i++) {
      const a = base + i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, c, b, b, c, d);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nrm, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}
// Ringprofil mit kleiner Fase, Maße in cm
function ringProfile(r0, r1, h, f = 0.07) {
  return [[r0, 0], [r0, h - f], [r0 + f, h], [r1 - f, h], [r1, h - f], [r1, 0]];
}
function roundedRect(w, h, r) {
  const s = new THREE.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
const polar = (aDeg, r) => [r * Math.sin(aDeg * Math.PI / 180), -r * Math.cos(aDeg * Math.PI / 180)];

// ---------- Gravur-Leinwand (nur Lookdev; die echte liefert C) ----------
const pow2 = (x) => 2 ** Math.ceil(Math.log2(Math.max(1, x)));
function engraveRing({ r0, r1, n, items = [], thin, labelOnly, sealedIdx = -1, scale = null }) {
  const pxTU = 4, w = Math.min(4096, pow2(2 * Math.PI * r1 * pxTU)), h = Math.max(64, pow2((r1 - r0) * pxTU * 2));
  const mk = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
  const cc = mk(), hc = mk();
  const C = cc.getContext('2d'), H = hc.getContext('2d');
  H.fillStyle = '#808080'; H.fillRect(0, 0, w, h);
  const yOf = (r) => (r1 - r) / (r1 - r0) * h;                // y 0 außen
  const xOf = (a) => ((a % 360) + 360) % 360 / 360 * w;       // x 0 = 12 Uhr, im Uhrzeigersinn
  const sxAt = (r) => (w / (2 * Math.PI * r)) / (h / (r1 - r0)); // Breitenausgleich je Radius
  const both = (fn) => { for (const [g, ink, depth] of [[C, null, null], [H, null, '#262626']]) fn(g, depth); };
  // Kanten
  both((g, depth) => {
    g.strokeStyle = depth || '#3a3150'; g.lineWidth = Math.max(1.5, h * 0.025);
    for (const y of [h * 0.06, h * 0.94]) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
  });
  const drawAt = (aDeg, r, fn) => {
    for (const off of [0, -w, w]) {
      for (const g of [C, H]) {
        g.save(); g.translate(xOf(aDeg) + off, yOf(r)); g.scale(sxAt(r), 1); fn(g, g === H); g.restore();
      }
    }
  };
  if (scale) {
    for (const t of scale.ticks) {
      const len = (t.major ? 10 : 6);
      drawAt(t.angle, r1 - 1, (g, isH) => { g.fillStyle = isH ? '#262626' : '#3a3150'; g.fillRect(-1.6, 0, 3.2, len * h / (r1 - r0)); });
      if (t.major) drawAt(t.angle, r0 + 20, (g, isH) => {
        g.fillStyle = isH ? '#303030' : '#3a3150'; g.font = `600 ${15 * h / (r1 - r0)}px "DejaVu Serif", Georgia, serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t.label, 0, 0);
      });
    }
  } else {
    const step = 360 / n, wTU = r1 - r0;
    for (let k = 0; k < n; k++) {
      drawAt(k * step - step / 2, r1, (g, isH) => { g.fillStyle = isH ? '#2a2a2a' : '#3a3150'; g.fillRect(-1.5, 0, 3, h); });
      const it = items[k] || {};
      const tuPx = h / wTU;
      if (it.glyph && !labelOnly) drawAt(k * step, thin ? (r0 + r1) / 2 : r0 + 0.66 * wTU, (g, isH) => {
        g.fillStyle = isH ? '#1c1c1c' : '#3a3150'; g.font = `${17 * tuPx}px "DejaVu Sans", "Noto Sans Math", serif`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.glyph, 0, 0);
      });
      if (!thin && it.short) drawAt(k * step, labelOnly ? (r0 + r1) / 2 - 3 : r0 + 0.2 * wTU + 2, (g, isH) => {
        g.fillStyle = isH ? '#3a3a3a' : (k === sealedIdx ? '#a39cb6' : '#6b6480');
        g.font = `600 ${8.6 * tuPx}px "DejaVu Serif", Georgia, serif`;
        g.letterSpacing = `${0.09 * 8.6 * tuPx}px`;
        g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(it.short.toUpperCase(), 0, 0);
      });
    }
  }
  // Schnittkante weich machen (Höhe)
  const hb = mk(), HB = hb.getContext('2d'); HB.filter = 'blur(0.8px)'; HB.drawImage(hc, 0, 0);
  const color = new THREE.CanvasTexture(cc), height = new THREE.CanvasTexture(hb);
  color.wrapS = height.wrapS = THREE.RepeatWrapping;
  return { color, height };
}

// ---------- Szene ----------
const group = new THREE.Group(); scene.add(group);
const PLATE = 754 * CM, T = 47 * CM;
{ // Platte
  const g = new THREE.ExtrudeGeometry(roundedRect(PLATE, PLATE, 30 * CM), { depth: T - 0.16, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 12 });
  g.rotateX(-Math.PI / 2); g.translate(0, -T + 0.08, 0);
  group.add(new THREE.Mesh(g, M.marble));
}
{ // Rahmen aus Mondsilber: 17 TU breit (außen 377, innen 360), 1 cm hoch, mit Fase
  const outer = roundedRect(PLATE, PLATE, 30 * CM), inner = roundedRect(720 * CM, 720 * CM, 14 * CM);
  outer.holes.push(inner);
  const g = new THREE.ExtrudeGeometry(outer, { depth: 0.75, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3, curveSegments: 16 });
  g.rotateX(-Math.PI / 2); g.translate(0, 0.12, 0);
  computeBoxUv(g);
  group.add(new THREE.Mesh(g, M.moonsilver));
}
{ // Scheibenbett: silberne Fassung r 298..302 TU
  const g = lathe(ringProfile(298 * CM, 304 * CM, 0.42, 0.06), 298 * CM, 304 * CM);
  group.add(new THREE.Mesh(g, M.moonsilver));
}
// Skala
const sc = view.scale;
{
  const tex = engraveRing({ r0: sc.r0, r1: sc.r1, scale: sc });
  const g = lathe(ringProfile(sc.r0 * CM, sc.r1 * CM, 0.5), sc.r0 * CM, sc.r1 * CM);
  group.add(new THREE.Mesh(g, M.ringStone(tex)));
  for (const mk of sc.marks) { // Lehrling/Magister: goldene Marke über die Skalenbreite
    const b = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, (sc.r1 - sc.r0 - 4) * CM), M.gold);
    const [x, z] = polar(mk.angle, (sc.r0 + sc.r1) / 2 * CM);
    b.position.set(x, 0.52, z); b.rotation.y = -mk.angle * Math.PI / 180; group.add(b);
  }
  // Perle
  const [px, pz] = polar(view.force.angle, 282 * CM);
  const pearl = new THREE.Mesh(new THREE.SphereGeometry(9 * CM, 48, 32), M.gold);
  pearl.position.set(px, 0.5 + 9 * CM * 0.55, pz); group.add(pearl);
}
// Ringe
const ringH = [0.55, 0.62, 0.58, 0.5, 0.62, 0.58, 0.55];
view.rings.forEach((r, i) => {
  const tex = engraveRing({ ...r, sealedIdx: r.items.findIndex((it) => it.sealed) });
  const g = lathe(ringProfile(r.r0 * CM, r.r1 * CM, ringH[i % ringH.length]), r.r0 * CM, r.r1 * CM);
  const mesh = new THREE.Mesh(g, M.ringStone(tex));
  mesh.rotation.y = -(-r.sel * 360 / r.n) * Math.PI / 180;
  group.add(mesh);
  // Glimmen des gewählten Feldes unter der Ley-Linie (bei 0°)
  if (!r.labelOnly || r.key === 'kind') {
    const step = 360 / r.n;
    const sg = new THREE.RingGeometry(r.r0 * CM + 0.05, r.r1 * CM - 0.05, 48, 1, 0, step * Math.PI / 180);
    sg.rotateX(-Math.PI / 2);                     // liegt flach; RingGeometry dreht gegen den Uhrzeigersinn ab +X
    const m = new THREE.Mesh(sg, M.selectGlow);
    m.rotation.y = Math.PI / 2 - (step / 2) * Math.PI / 180; // Mitte des Sektors auf 12 Uhr
    m.position.y = ringH[i % ringH.length] + 0.004;
    group.add(m);
  }
});
// Radiusring (vier Felder) und Mitte
{
  const c = view.center;
  const tex = engraveRing({ r0: c.r0, r1: c.r1, n: 4, items: c.options.map((o) => ({ short: o.label })), labelOnly: true });
  group.add(new THREE.Mesh(lathe(ringProfile(c.r0 * CM, c.r1 * CM, 0.45), c.r0 * CM, c.r1 * CM), M.ringStone(tex)));
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(c.pool * CM, c.pool * CM, 0.4, 128), M.inlay);
  pool.position.y = 0.2; group.add(pool);
  // innerer Ring r 46 und Sigille (Sichel-Schale, offener Ring, Tropfen) in Mondsilber
  group.add(new THREE.Mesh(lathe(ringProfile(44 * CM, 47 * CM, 0.47, 0.03), 44 * CM, 47 * CM, 192), M.moonsilver));
  const sig = new THREE.Group(); sig.position.set(0, 0.4, -6 * 0.68 * CM);
  const crescent = new THREE.Shape(); crescent.absarc(0, 0, 22 * 0.68 * CM, Math.PI * 1.05, Math.PI * 1.95, false);
  crescent.absarc(0, 6 * 0.68 * CM, 19 * 0.68 * CM, Math.PI * 1.9, Math.PI * 1.1, true);
  const ex = (s, d = 0.06) => { const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelThickness: 0.025, bevelSize: 0.02, bevelSegments: 2, curveSegments: 32 }); g.rotateX(-Math.PI / 2); computeBoxUv(g); return g; };
  sig.add(new THREE.Mesh(ex(crescent), M.moonsilver));
  const ringS = new THREE.Shape(); ringS.absarc(0, 0, 11 * 0.68 * CM, 0.35, Math.PI * 2 - 0.35, false); ringS.absarc(0, 0, 8 * 0.68 * CM, Math.PI * 2 - 0.35, 0.35, true);
  const rm = new THREE.Mesh(ex(ringS), M.moonsilver); rm.position.z = -4 * 0.68 * CM; rm.rotation.y = Math.PI / 2; sig.add(rm);
  const drop = new THREE.Mesh(new THREE.SphereGeometry(3.2 * 0.68 * CM, 24, 16), M.moonsilver); drop.scale.set(1, 0.6, 1.5); drop.position.set(0, 0.06, 24 * 0.68 * CM - 9 * CM); sig.add(drop);
  group.add(sig);
}
// Ley-Linie mit Edelstein
const side = P.side;
{
  const R0 = 76 * CM, R1 = (view.outerR + 2) * CM, len = R1 - R0;
  const top = Math.max(...ringH) + 0.18;
  const core = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, len), side === 'now' ? M.leyGlowNow : M.leyGlow);
  core.position.set(0, top, -(R0 + len / 2)); group.add(core);
  const halo = new THREE.Mesh(new THREE.PlaneGeometry(len + 0.6, 1.1), side === 'now' ? M.leyHaloNow : M.leyHalo);
  halo.geometry.rotateX(-Math.PI / 2); halo.geometry.rotateY(Math.PI / 2);  // u längs der Linie, v quer
  halo.position.set(0, top - 0.05, -(R0 + len / 2)); group.add(halo);
  // Fassung der Linie: zwei feine Silberstege
  for (const dx of [-0.16, 0.16]) {
    const s = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, len), M.moonsilver);
    s.position.set(dx, top - 0.02, -(R0 + len / 2)); group.add(s);
  }
  const gem = new THREE.Mesh(new THREE.OctahedronGeometry(1, 0), side === 'now' ? M.leyGlowNow : M.leyGlow);
  gem.scale.set(9 * CM, 0.32, 10 * CM);
  gem.position.set(0, top + 0.08, -(view.outerR + 2) * CM); group.add(gem);
  const gh = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 2.4), side === 'now' ? M.leyHaloNow : M.leyHalo);
  gh.geometry.rotateX(-Math.PI / 2); gh.position.copy(gem.position).y -= 0.1;
  gh.material = gh.material.clone(); gh.material.alphaMap = radialHalo(); gh.material.opacity *= 0.9; group.add(gh);
}

function computeBoxUv(g) { // grobe UV für Extrude-Teile aus Silber: Strich längs x
  const p = g.attributes.position, uv = new Float32Array(p.count * 2);
  for (let i = 0; i < p.count; i++) { uv[i * 2] = p.getX(i) * 0.08; uv[i * 2 + 1] = p.getZ(i) * 0.08 + p.getY(i) * 0.08; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}
function radialHalo() {
  const W = 64, d = new Uint8Array(W * W * 4);
  for (let y = 0; y < W; y++) for (let x = 0; x < W; x++) {
    const u = (x + 0.5) / W * 2 - 1, v = (y + 0.5) / W * 2 - 1, a = Math.round(255 * Math.exp(-(u * u + v * v) * 5));
    const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = a; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, W); t.needsUpdate = true; return t;
}

// ---------- Kamera ----------
const camera = new THREE.PerspectiveCamera(20, innerWidth / innerHeight, 1, 1000);
function placeCamera() {
  camera.aspect = innerWidth / innerHeight;
  if (P.cam === 'close') {
    // 35° aus der Senkrechten, nah an Ley-Linie, Edelstein, Skala und Rahmen oben
    const tilt = 35 * Math.PI / 180, d = 72, target = new THREE.Vector3(1.5, 0.3, -9.5);
    camera.fov = 20;
    camera.position.set(target.x + 9, target.y + d * Math.cos(tilt), target.z + d * Math.sin(tilt));
    camera.lookAt(target);
  } else {
    // fast senkrecht (8°), ganzes Tablett samt Rahmen im Bild
    const tilt = 8 * Math.PI / 180, need = 44;   // cm sichtbar in der Höhe
    camera.fov = 20;
    const d = need / 2 / Math.tan(camera.fov / 2 * Math.PI / 180);
    camera.position.set(0, d * Math.cos(tilt), d * Math.sin(tilt));
    camera.lookAt(0, 0, 0.4);
  }
  camera.updateProjectionMatrix();
}
placeCamera();
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight, false); placeCamera(); });

await M.ready;
await new Promise((r) => requestAnimationFrame(r));
const tCompile = performance.now();
renderer.compile(scene, camera);
let frames = 0;
function loop() {
  renderer.render(scene, camera);
  if (++frames === 2) {
    const now = performance.now();
    const res = performance.getEntriesByType('resource').filter((e) => e.name.includes('/textures/'));
    const bytes = res.reduce((s, e) => s + (e.encodedBodySize || e.transferSize || 0), 0);
    window.__lookdev = { ready: true, msTotal: Math.round(now - t0), msTextures: Math.round(Math.max(0, ...res.map((e) => e.responseEnd)) - 0),
      msCompile: Math.round(now - tCompile), textureKB: Math.round(bytes / 1024), files: res.map((e) => [e.name.split('/').pop(), Math.round(e.duration)]) };
    document.getElementById('stat').textContent = `bereit ${window.__lookdev.msTotal} ms · Texturen ${window.__lookdev.textureKB} KB`;
  }
  requestAnimationFrame(loop);
}
document.getElementById('tag').textContent = `Variante ${P.v} · Adern ${P.veins} · ${P.marble === 'cc0' ? 'CC0 Marble019' : 'prozedural'} · ${P.tm.toUpperCase()}`;
loop();
