// Ringprofil -> Ring-Geometrie (Agent E). ES-Modul ohne Abhängigkeiten.
// spec = Inhalt von tab_ringprofil.json (oder _b). Maße: TU nach Vertrag 2, Ausgabe in cm.
//
// ringProfile(spec, r0TU, r1TU)  -> [[radiusCm, yCm], ...] im Uhrzeigersinn (wie Vertrag 10), feste Fase/Stufe/Fuge
// ringArrays(spec, r0TU, r1TU, {segments}) -> {position, normal, uv, index} (Float32Array/Uint32Array)
//   - Querschnittkanten hart (je Profilsegment eigene Normale), entlang des Umlaufs weich
//   - Vorderseiten zeigen nach außen (three rendert einseitig)
//   - Lage nach Vertrag 2: x = r·sin a, z = −r·cos a, a im Uhrzeigersinn ab 12 Uhr
//   - uv.x = a/360 (0 bei 12 Uhr, Naht dort doppelt), uv.y = (r − r0)/(r1 − r0) radial, 0 innen, 1 außen
//     (passt zu engrave.js mit flipY = true: Canvas-y 0 = Außenkante)
// ringGeometry(THREE, spec, r0TU, r1TU, opts) -> THREE.BufferGeometry aus ringArrays

export const TU_CM = 1 / 19;

export function ringProfile(spec, r0TU, r1TU) {
  const W = (r1TU - r0TU) * TU_CM, R0 = r0TU * TU_CM;
  return spec.pointsAnchored.map(([anchor, dx, y]) => [R0 + (anchor === 'inner' ? dx : W - dx), y]);
}

export function ringArrays(spec, r0TU, r1TU, { segments = 256 } = {}) {
  const ccw = ringProfile(spec, r0TU, r1TU).slice().reverse();   // gegen den Uhrzeigersinn: außen liegt rechts der Laufrichtung
  const R0 = r0TU * TU_CM, R1 = r1TU * TU_CM, n = ccw.length, N = segments;
  const cols = N + 1, perSeg = 2 * cols;
  const pos = new Float32Array(n * perSeg * 3), nor = new Float32Array(n * perSeg * 3), uv = new Float32Array(n * perSeg * 2);
  const idx = new Uint32Array(n * N * 6);
  let v = 0, t = 0;
  for (let k = 0; k < n; k++) {
    const p = ccw[k], q = ccw[(k + 1) % n];
    const dx = q[0] - p[0], dy = q[1] - p[1], len = Math.hypot(dx, dy) || 1;
    const nr = dy / len, ny = -dx / len;                          // rechte Normale = nach außen
    const base = v;
    for (const [r, y] of [p, q]) {
      for (let i = 0; i <= N; i++) {
        const a = (2 * Math.PI * i) / N, s = Math.sin(a), c = Math.cos(a);
        pos.set([r * s, y, -r * c], v * 3);
        nor.set([nr * s, ny, -nr * c], v * 3);
        uv.set([i / N, Math.min(1, Math.max(0, (r - R0) / (R1 - R0)))], v * 2);
        v++;
      }
    }
    for (let i = 0; i < N; i++) {
      const a0 = base + i, a1 = base + i + 1, b0 = base + cols + i, b1 = base + cols + i + 1;
      // Windung so, dass (b-a)x(c-a) in Richtung der Normale zeigt (geprüft in 3d/tests/e_ringprofil_test.mjs)
      idx.set([a0, b0, a1, a1, b0, b1], t);
      t += 6;
    }
  }
  return { position: pos, normal: nor, uv, index: idx };
}

export function ringGeometry(THREE, spec, r0TU, r1TU, opts) {
  const a = ringArrays(spec, r0TU, r1TU, opts);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(a.position, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(a.normal, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(a.uv, 2));
  g.setIndex(new THREE.BufferAttribute(a.index, 1));
  return g;
}
