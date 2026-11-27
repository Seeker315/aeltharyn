// materials.js — Materialien des Leywielder-Tabletts (Agent D, Vertrag Abschnitt 9).
//
//   import * as THREE from 'three';
//   import { create } from './materials.js';
//   const M = create(THREE, renderer, 'a', { veins: 'mid', marble: 'proc' });
//   await M.ready;                                  // Texturen geladen (zusätzlich zum Vertrag)
//   scene.environment = M.envMap;
//   renderer.toneMapping = M.toneMapping; renderer.toneMappingExposure = M.toneMappingExposure;
//   ring.material = M.ringStone({ color, height }); // je Ring ein eigenes Material
//
// Vereinbarungen für B (siehe auch Bericht D):
// - Szeneneinheit 1 = 1 cm. Marmor wird NICHT über die Geometrie-UV gelegt, sondern planar aus
//   den objektlokalen Koordinaten (x, −z) projiziert, Kachel = M.marbleTileCm. So dreht sich die
//   Maserung mit dem Ring mit, und Lathe, Box und GLB brauchen keine passende UV. Die Seitenwände
//   (|normal.y| < 0,5) bekommen (x+z, y). Skalierte Meshes: Projektion folgt den lokalen Einheiten.
// - ringStone: Gravur über uv (Kanal 0) wie in Vertrag 8: u 0..1 = 0..360° im Uhrzeigersinn ab 12 Uhr,
//   v = 0 innen, v = 1 außen. color = sRGB mit transparentem Grund, height = linear (0,5 = Fläche).
//   ringStone setzt colorSpace, Anisotropie und needsUpdate an beiden Texturen selbst.
//   Normal Map (Marmor) und Bump (Gravur) wirken zusammen (three 0.187 nimmt sonst nur eine davon).
// - Glimmen ohne Bloom: Kern mit emissive (leyGlow, leyGlowNow) plus additive Halo-Ebene
//   (leyHalo, leyHaloNow, selectGlow; MeshBasicMaterial, AdditiveBlending, depthWrite aus).
//   Pulsieren: B ändert halo.opacity und glow.emissiveIntensity (Grundwerte in M.base).

import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const VARIANTS = {
  // a: warm weiß, feine Adern, seidiges Silber
  a: {
    bodyA: '#fbf8f2', bodyB: '#ece6dc', vein: '#8a8590', fine: '#b8b2b4',
    veinK: 0.55, fineK: 0.40, cloudK: 0.30,
    roughness: 0.30, clearcoat: 0.40, clearcoatRoughness: 0.10,
    silver: '#d8d6e2', silverRough: 0.30, silverAniso: 0.55, silverNormal: 0.35,
    gold: '#e0b955', goldRough: 0.28,
    engrave: '#3a3150', engraveK: 0.92, bump: 3.5,
  },
  // b: kühl, kräftigere Adern, hellpoliertes Silber
  b: {
    bodyA: '#f3f4f8', bodyB: '#d8dae4', vein: '#5a5c6c', fine: '#9a9cab',
    veinK: 0.85, fineK: 0.55, cloudK: 0.40,
    roughness: 0.26, clearcoat: 0.50, clearcoatRoughness: 0.05,
    silver: '#e6e5f2', silverRough: 0.25, silverAniso: 0.15, silverNormal: 0.15,
    gold: '#e6c062', goldRough: 0.25,
    engrave: '#2f2944', engraveK: 0.95, bump: 4.0,
  },
  // c: sehr weich, cremig, dunkles antikes Silber
  c: {
    bodyA: '#f7efe0', bodyB: '#eadcc2', vein: '#a89a86', fine: '#cfc1a8',
    veinK: 0.30, fineK: 0.25, cloudK: 0.45,
    roughness: 0.34, clearcoat: 0.30, clearcoatRoughness: 0.18,
    silver: '#8e8a9c', silverRough: 0.35, silverAniso: 0.40, silverNormal: 0.55,
    gold: '#b88f3c', goldRough: 0.34,
    engrave: '#3e3446', engraveK: 0.88, bump: 3.0,
  },
};
const VEINS = { weak: 0.5, mid: 1.0, strong: 1.6 };
const TEX = new URL('../textures/', import.meta.url);

export const variants = Object.keys(VARIANTS);

export function create(THREE, renderer, variant = 'a', opts = {}) {
  const V = { ...(VARIANTS[variant] || VARIANTS.a), ...(opts.overrides || {}) };
  const veinMul = typeof opts.veins === 'number' ? opts.veins : (VEINS[opts.veins] ?? 1);
  const marbleKind = opts.marble === 'cc0' ? 'cc0' : 'proc';
  const tileCm = opts.tileCm || 32;
  const maxAniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  const col = (hex) => new THREE.Color(hex); // sRGB-Hex → lineare Arbeitsfarbe

  // ---- Umgebung ----
  const pmrem = new THREE.PMREMGenerator(renderer);
  // Die Hauptlampe der RoomEnvironment hängt senkrecht über dem Ursprung; bei fast senkrechter Kamera
  // spiegelte jede polierte Fläche genau diese Lampe (Stein grau verwaschen, Einlegestein hell).
  // Darum wird der Raum gekippt: die Lampen stehen schräg, Spiegelungen streifen statt zu blenden.
  const room = new RoomEnvironment();
  const er = opts.envRotation || [1.1, 0, 0.6];
  room.rotation.set(er[0], er[1], er[2]);
  room.updateMatrixWorld(true);
  const envMap = pmrem.fromScene(room, 0.04).texture;
  room.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
  pmrem.dispose();

  // ---- Texturen ----
  const pending = [];
  // eigener Lader, damit ready auf jede Datei wartet und Fehler meldet
  const load = (file, srgb) => {
    const t = new THREE.Texture();
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = maxAniso;
    pending.push(new Promise((res, rej) => {
      new THREE.ImageLoader().load(new URL(file, TEX).href, (img) => { t.image = img; t.needsUpdate = true; res(); },
        undefined, () => rej(new Error('materials.js: Textur fehlt ' + file)));
    }));
    return t;
  };
  const T = marbleKind === 'cc0'
    ? { map: load('cc0_marble019_color_2048.webp', true), nr: load('cc0_marble019_nr_2048.webp', false) }
    : { map: load('marble_mask_2048.webp', false), nr: load('marble_nr_2048.webp', false) };
  T.brush = load('silver_brush_1024.webp', false);
  T.inlay = load('inlay_color_1024.webp', true);
  const haloTex = makeHaloTexture(THREE);

  // ---- gemeinsame Marmor-Uniforms (ein Satz für alle Marmorflächen, Variante umschaltbar) ----
  const MU = {
    uMarbleTile: { value: 1 / tileCm },
    uBodyA: { value: col(V.bodyA) }, uBodyB: { value: col(V.bodyB) },
    uVeinCol: { value: col(V.vein) }, uFineCol: { value: col(V.fine) },
    uVeinK: { value: V.veinK * veinMul }, uFineK: { value: V.fineK * Math.sqrt(veinMul) },
    uCloudK: { value: V.cloudK },
  };

  function marbleMaterial(extra = {}) {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: T.map, normalMap: T.nr, roughnessMap: T.nr,
      normalScale: new THREE.Vector2(0.6, 0.6),
      roughness: V.roughness / 0.75, // Rauheitsfaktor der Textur liegt im Mittel bei 0,75
      metalness: 0, clearcoat: V.clearcoat, clearcoatRoughness: V.clearcoatRoughness,
      ior: 1.49, specularIntensity: 0.6,
      ...extra,
    });
    m.userData.marble = { offset: new THREE.Vector2(0, 0) };
    return m;
  }

  // Shader-Eingriff für Marmor (mode 'proc' | 'color') und optional Gravur
  function patchStone(m, mode, engrave) {
    const local = {
      uMarbleOff: { value: m.userData.marble.offset },
      uEngK: { value: V.engraveK },
      engraveMap: { value: engrave ? engrave.color : null },
    };
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, MU, local);
      if (mode === 'color') sh.uniforms.uVeinK = m.userData.colorContrast || { value: 1 };
      sh.defines = sh.defines || {};
      sh.defines[mode === 'proc' ? 'MARBLE_PROC' : 'MARBLE_COLOR'] = '';
      if (engrave) sh.defines.USE_ENGRAVE = '';
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', `#include <common>
uniform float uMarbleTile; uniform vec2 uMarbleOff;
#ifdef USE_ENGRAVE
varying vec2 vEngUv;
#endif`)
        .replace('#include <uv_vertex>', `#include <uv_vertex>
{
  vec2 mp = abs(normal.y) > 0.5 ? vec2(position.x, -position.z) : vec2(position.x + position.z, position.y);
  vec2 mUv = mp * uMarbleTile + uMarbleOff;
  #ifdef USE_MAP
  vMapUv = mUv;
  #endif
  #ifdef USE_NORMALMAP
  vNormalMapUv = mUv;
  #endif
  #ifdef USE_ROUGHNESSMAP
  vRoughnessMapUv = mUv;
  #endif
  #ifdef USE_ENGRAVE
  vEngUv = uv;
  #endif
}`);
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform vec3 uBodyA, uBodyB, uVeinCol, uFineCol;
uniform float uVeinK, uFineK, uCloudK, uEngK;
#ifdef USE_ENGRAVE
uniform sampler2D engraveMap;
varying vec2 vEngUv;
#endif`)
        .replace('#include <map_fragment>', `
float engMask = 0.0;
#ifdef USE_MAP
{
  vec4 mt = texture2D(map, vMapUv);
  #ifdef MARBLE_PROC
  vec3 c = mix(uBodyB, uBodyA, smoothstep(0.5 - uCloudK, 0.5 + uCloudK, mt.r));
  c = mix(c, uFineCol, clamp(mt.b * uFineK, 0.0, 1.0));
  c = mix(c, uVeinCol, clamp(mt.g * uVeinK, 0.0, 1.0));
  #else
  vec3 c = mix(vec3(0.80), mt.rgb, uVeinK);                     // Aderstärke als Kontrast um Mittelgrau
  c *= mix(vec3(1.0), uBodyA / max(max(uBodyA.r, uBodyA.g), uBodyA.b), 0.6);
  #endif
  diffuseColor.rgb *= c;
}
#endif
#ifdef USE_ENGRAVE
{
  vec4 eg = texture2D(engraveMap, vEngUv);
  float eh = texture2D(bumpMap, vBumpMapUv).r;
  float cut = clamp((0.5 - eh) * 3.0, 0.0, 1.0);
  diffuseColor.rgb *= 1.0 - 0.45 * cut;                          // Schatten im Schnitt
  diffuseColor.rgb = mix(diffuseColor.rgb, eg.rgb, eg.a * uEngK);
  engMask = max(eg.a, cut);
}
#endif`)
        .replace('texelRoughness.g;', `texelRoughness.b;
#ifdef USE_ENGRAVE
roughnessFactor = mix(roughnessFactor, 0.7, engMask);        // im Schnitt matt, nicht poliert
#endif`)
        .replace('#include <normal_fragment_maps>', `
#ifdef USE_NORMALMAP_TANGENTSPACE
{
  vec3 mapN = texture2D(normalMap, vNormalMapUv).xyz * 2.0 - 1.0;
  mapN = vec3(mapN.xy, sqrt(saturate(1.0 - dot(mapN.xy, mapN.xy))));   // RG gepackt, B = Rauheit
  mapN.xy *= normalScale;
  normal = normalize(tbn * mapN);
}
#endif
#ifdef USE_BUMPMAP
normal = perturbNormalArb(-vViewPosition, normal, dHdxy_fwd(), faceDirection);
#endif`)
        .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
#if defined(USE_CLEARCOAT) && defined(USE_ENGRAVE)
material.clearcoat *= 1.0 - engMask;                          // Klarlack liegt nicht im Schnitt
#endif`);
    };
    m.customProgramCacheKey = () => `ley-stone-${mode}-${engrave ? 'e' : 'n'}`;
    m.userData.uniforms = local;
    return m;
  }

  // Normal Map mit RG-Packung (B = Rauheit) für Metalle; uv aus der Geometrie (Lathe: Strich rundum)
  function patchMetal(m) {
    m.onBeforeCompile = (sh) => {
      sh.fragmentShader = sh.fragmentShader
        .replace('texelRoughness.g;', 'texelRoughness.b;')
        .replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
          'vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0; mapN = vec3(mapN.xy, sqrt(saturate(1.0 - dot(mapN.xy, mapN.xy))));');
    };
    m.customProgramCacheKey = () => 'ley-metal';
    return m;
  }

  const marbleMode = marbleKind === 'cc0' ? 'color' : 'proc';
  const marble = patchStone(marbleMaterial(), marbleMode, null);
  if (marbleKind === 'cc0') marble.userData.colorContrast = { value: 0.35 + 0.65 * Math.min(veinMul, 1.6) };

  function ringStone({ color, height } = {}) {
    for (const [t, srgb] of [[color, true], [height, false]]) {
      if (!t) continue;
      const cs = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      if (t.colorSpace !== cs || t.anisotropy !== maxAniso) {
        t.colorSpace = cs; t.anisotropy = maxAniso; t.needsUpdate = true;
      }
    }
    const m = marbleMaterial(height ? { bumpMap: height, bumpScale: V.bump } : {});
    if (marbleKind === 'cc0') m.userData.colorContrast = marble.userData.colorContrast;
    return patchStone(m, marbleMode, color && height ? { color, height } : null);
  }

  const moonsilver = patchMetal(new THREE.MeshPhysicalMaterial({
    color: col(V.silver), metalness: 1, roughness: V.silverRough / 0.75,
    normalMap: T.brush, roughnessMap: T.brush, normalScale: new THREE.Vector2(V.silverNormal, V.silverNormal),
    anisotropy: V.silverAniso, anisotropyRotation: 0,
  }));

  const gold = patchMetal(new THREE.MeshPhysicalMaterial({
    color: col(V.gold), metalness: 1, roughness: V.goldRough / 0.75,
    normalMap: T.brush, roughnessMap: T.brush, normalScale: new THREE.Vector2(0.06, 0.06),
    emissive: col('#5a3c08'), emissiveIntensity: 0.25,       // Kraft: ein Hauch Eigenleuchten
  }));

  const inlay = (() => {
    const m = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, map: T.inlay, normalMap: T.nr, roughnessMap: T.nr,
      normalScale: new THREE.Vector2(0.3, 0.3), roughness: 0.22 / 0.75,
      clearcoat: 0.5, clearcoatRoughness: 0.06, ior: 1.5, specularIntensity: 0.5,
    });
    m.userData.marble = { offset: new THREE.Vector2(0.37, 0.61) };
    m.userData.colorContrast = { value: 1 };
    return patchStone(m, 'color', null);
  })();
  // der Einlegestein soll nicht vom Marmor-Farbton der Variante getönt werden
  inlay.onBeforeCompile = ((orig) => (sh) => {
    orig(sh);
    sh.fragmentShader = sh.fragmentShader.replace(
      'c *= mix(vec3(1.0), uBodyA / max(max(uBodyA.r, uBodyA.g), uBodyA.b), 0.6);', '');
  })(inlay.onBeforeCompile);
  inlay.customProgramCacheKey = () => 'ley-stone-inlay';

  // ---- Glimmen ----
  const VIOLET = '#8f72ff', VIOLET_HOT = '#b9a6ff', SILVERGLOW = '#dfe2ff';
  const leyGlow = new THREE.MeshStandardMaterial({
    color: col('#3b2a80'), roughness: 0.25, metalness: 0,
    emissive: col(VIOLET), emissiveIntensity: 1.0,
  });
  const leyGlowNow = new THREE.MeshStandardMaterial({
    color: col('#e8e8f2'), roughness: 0.18, metalness: 1,
    emissive: col(SILVERGLOW), emissiveIntensity: 0.35,
  });
  const additive = (hex, opacity) => new THREE.MeshBasicMaterial({
    color: col(hex), alphaMap: haloTex, transparent: true, opacity,
    blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const leyHalo = additive(VIOLET, 0.55);
  const leyHaloNow = additive(SILVERGLOW, 0.22);
  // gewähltes Feld: auf weißem Stein hellt additives Licht nichts auf, darum ein violetter Schleier
  // (normale Mischung, wie heute #7b5cff24) plus etwas Eigenleuchten
  const selectGlow = new THREE.MeshBasicMaterial({
    color: col('#7b5cff'), transparent: true, opacity: 0.085,
    depthWrite: false, toneMapped: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });

  const tm = opts.toneMapping || 'aces';
  const toneMapping = { agx: THREE.AgXToneMapping, aces: THREE.ACESFilmicToneMapping, neutral: THREE.NeutralToneMapping }[tm] ?? THREE.ACESFilmicToneMapping;
  const toneMappingExposure = { agx: 1.35, aces: 0.95, neutral: 1.0 }[tm] ?? 0.95;

  const all = [marble, moonsilver, gold, inlay, leyGlow, leyGlowNow, leyHalo, leyHaloNow, selectGlow];
  return {
    envMap, toneMapping, toneMappingExposure,
    marble, ringStone, moonsilver, inlay, gold, leyGlow, leyGlowNow, selectGlow,
    // zusätzlich zum Vertrag
    leyHalo, leyHaloNow, haloTexture: haloTex,
    environmentIntensity: 1.0,
    marbleTileCm: tileCm,
    engraveColor: V.engrave,          // Vorschlag für den Gravurton je Variante (C/B)
    base: { leyEmissive: 1.0, leyHalo: 0.55, nowEmissive: 0.35, nowHalo: 0.22, select: 0.085 },
    variant, veins: veinMul, marbleKind,
    ready: Promise.all(pending).then(() => undefined),
    dispose() {
      envMap.dispose(); haloTex.dispose();
      Object.values(T).forEach((t) => t.dispose());
      all.forEach((m) => m.dispose());
    },
  };
}


// weiche Halo-Maske: quer (v) gaußförmig, längs (u) mit weichen Enden; als alphaMap (liest G)
function makeHaloTexture(THREE) {
  const W = 64, H = 64, d = new Uint8Array(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const v = (y + 0.5) / H * 2 - 1, u = (x + 0.5) / W;
    const across = Math.exp(-v * v * 4.5);
    const ends = Math.min(1, u / 0.08, (1 - u) / 0.08);
    const a = Math.round(255 * across * Math.max(0, ends));
    const i = (y * W + x) * 4; d[i] = d[i + 1] = d[i + 2] = a; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat);
  t.colorSpace = THREE.NoColorSpace; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearFilter;
  t.needsUpdate = true;
  return t;
}
