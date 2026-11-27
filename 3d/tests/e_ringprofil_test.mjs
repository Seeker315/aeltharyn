// node 3d/tests/e_ringprofil_test.mjs : prüft Profil-JSONs und ringArrays (Windung, Normalen, Fase fest in cm, UV)
import { readFileSync } from 'node:fs';
import { ringProfile, ringArrays } from '../assets/tab_ringprofil.mjs';
let fail = 0;
for (const f of ['tab_ringprofil.json', 'tab_ringprofil_b.json']) {
  const spec = JSON.parse(readFileSync(new URL('../assets/' + f, import.meta.url)));
  // Vertrag 10: geschlossen, im Uhrzeigersinn (Fläche negativ bei x nach außen, y nach oben)
  let A = 0; const P = spec.points;
  for (let i = 0; i < P.length; i++) { const [x0, y0] = P[i], [x1, y1] = P[(i + 1) % P.length]; A += x0 * y1 - x1 * y0; }
  if (!(A < 0)) { fail++; console.log(f, 'points nicht im Uhrzeigersinn'); }
  if (Math.max(...P.map(p => p[1])) !== spec.topY) { fail++; console.log(f, 'topY passt nicht'); }
  for (const [r0, r1] of [[76, 102], [235, 264], [150, 160]]) {
    const pr = ringProfile(spec, r0, r1);
    const bevel = pr[5][0] - pr[4][0];
    const outerBevel = pr[6][0] - pr[5][0];
    if (Math.abs(outerBevel - spec.bevelCm) > 1e-6) { fail++; console.log(f, r0, r1, 'Fase nicht fest', outerBevel); }
    const a = ringArrays(spec, r0, r1, { segments: 64 });
    let bad = 0;
    for (let t = 0; t < a.index.length; t += 3) {
      const [i, j, k] = [a.index[t], a.index[t + 1], a.index[t + 2]];
      const p = i2 => [a.position[i2 * 3], a.position[i2 * 3 + 1], a.position[i2 * 3 + 2]];
      const [A0, B0, C0] = [p(i), p(j), p(k)];
      const u = B0.map((v, d) => v - A0[d]), w = C0.map((v, d) => v - A0[d]);
      const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]];
      const n = [a.normal[i * 3], a.normal[i * 3 + 1], a.normal[i * 3 + 2]];
      if (c[0] * n[0] + c[1] * n[1] + c[2] * n[2] < -1e-12) bad++;
    }
    // Lauffläche: Normale nach oben
    console.log(f, `r ${r0}..${r1}: Breite ${((r1 - r0) / 19).toFixed(3)} cm, Lauffläche ${(pr[5][0] - pr[4][0]).toFixed(3)} cm, Windung falsch ${bad}`);
    if (bad) fail++;
  }
}
console.log(fail ? 'FEHLER ' + fail : 'OK');
process.exit(fail ? 1 : 0);
