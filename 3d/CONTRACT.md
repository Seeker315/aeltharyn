# Vertrag: Leywielder-Tablett, Logik und Darstellung getrennt (v2)

Stand 27.11.2026. v1 liegt daneben (`CONTRACT-v1-2026-11-27.md`); v2 arbeitet den unabhängigen Prüfbericht ein (16 Befunde). **Zielgerät ist der Desktop** (Seeker: für WoW-Spieler am Computer, mobil ist Nebensache). Das Handy muss laufen, wird aber nicht optimiert. Gilt für alles unter `/3d/`. Die Seite im Repo-Wurzelordner bleibt unangetastet, bis Seeker den Prototyp freigibt.

## 1. Grundsatz

Die Logik bleibt in `script.js` und heißt hier **Steuerung**: Zustand `Z`, `T.side`, `gFormula`, `run`, `tResult`, Codex, Kopfzeile `tHead`, Klang `tTick`, localStorage. Die Steuerung baut eine **Ansicht** (`TabletView`, reines Datenobjekt, alle Texte fertig formatiert) und gibt sie dem **Renderer**. Der Renderer zeichnet nur die Scheibe samt Platte und meldet Bedienung als **Ereignisse**. Er entscheidet nie, ob eine Stellung gilt.

Renderer sind **eigenständig**: Sie sehen keine Variable aus `script.js` (dort ist alles blocklokal in `{ … }`). Alles, was sie brauchen, steht in der Ansicht oder in diesem Vertrag.

Zwei Renderer: `svg` (die heutige Zeichenschicht, herausgelöst) und `three` (three.js **0.187.0**, WebGL2).

**Gehört dem Renderer** (alles in der Scheibe und auf der Platte): Platte, Eckmonde, Skala mit Zahlen, Lehrling/Magister-Marken und Mondsicheln, Perle, Ringe, Glimmen unter der Ley-Linie, Marken der anderen Seite, Ley-Linie mit Pulsieren, Edelstein, Worte SHALL BE / AS IT IS, Radiusring, Mitte mit Sigille und spared/not spared, eingravierter Name oben (`plate.name`) und Kraftzeile unten (`force.label`), Abdunkeln bei busy.
**Gehört der Steuerung** (HTML um die Scheibe): Kopfzeile mit Knöpfen, Codex-Leiste, Formel und Partitur oben, Namensplatte/Kraft/Zeilen darunter (`#tgauge`), Randbemerkungen und Klartext, Emotes, Unterseite.

## 2. Maße und Richtungen

**TU** = eine Einheit des heutigen SVG-viewBox `0 0 760 760`, Mittelpunkt (380, 380). Radien in TU vom Mittelpunkt.
- **3D: 1 TU = 1/19 cm** (760 TU = 40 cm).
- **Achsen 3D:** Y oben, X nach rechts, +Z zum Betrachter am unteren Bildrand. **12 Uhr = −Z.** Ein Punkt bei Winkel a (Grad) und Radius r liegt bei `x = r·sin a, z = −r·cos a` (in cm: r/19).
- **Winkel:** 0 = 12 Uhr (unter der Ley-Linie), **im Uhrzeigersinn von oben gesehen positiv**. Feld k eines Rings mit n Feldern sitzt bei `k·360/n`; Ringstellung für Feld k: `θ = −k·360/n`. In three: `mesh.rotation.y = −θ·π/180` (three dreht von oben gesehen gegen den Uhrzeigersinn positiv). Beim Einrasten nimmt der Renderer den kürzesten Weg und hält seinen eigenen fortlaufenden Winkel je Ring.

Feste Lage (TU): siehe Anhang A.

## 3. Die Ansicht (Steuerung → Renderer)

```js
TabletView = {
  side: 'then' | 'now',
  busy: false,
  reduceMotion: false,            // jedes Mal aus matchMedia gelesen; Wechsel zur Laufzeit wirkt beim nächsten show
  outerR: 264,                    // Außenkante des äußersten Rings (TU); Ley-Linie bis outerR+2, Edelstein-Spitze bei outerR+12
  rings: [ Ring, ... ],           // von innen nach außen
  center: { spare: true, area: false, rad: 2, r0: 56, r1: 74, pool: 52,
            label: 'spared',      // fertiger Text in der Mitte
            options: [ {v:1, label:'4 paces'}, {v:2, label:'8 paces'}, {v:3, label:'12 paces'}, {v:4, label:'16 paces'} ] },
  force:  { vanyr: 8, angle: -42.1, label: '8 vanyr · about 27 mana' },   // angle = Lage der Perle auf der Skala, Grad nach 2.
  plate:  { name: 'Frostbolt' },
  scale:  { r0: 266, r1: 298, max: 3000,
            ticks: [ {v, angle, major, label} ... ],      // label nur bei major ('1', '3', '10', '30', '100', '300', '1,000', '3,000')
            marks: [ {v:30, angle, label:'apprentice'}, {v:2500, angle, label:'magister'} ] }
}
Ring = {
  key, label,                     // label für aria
  r0, r1, n,
  items: [ {id, glyph, name, short, sealed} ],   // short = name, auf 22 Zeichen mit … gekürzt; glyph darf '' sein
  sel,                            // gewähltes Feld 0..n−1
  other,                          // Feld der anderen Seite, NUR bei prop-Ringen, sonst null
  measure, locked, prop, thin, labelOnly
}
```
Leere Formel (Ringe stehen gleich): `force` und `plate` tragen den letzten gültigen Stand weiter; die Steuerung zeigt im HTML "Nothing changes".

Testdaten: `3d/src/fixtures.json` (Start, alle neun Codex-Werke, Frostbolt auf Seite `now`, Frost Nova mit Radius 4, Arcane Missiles mit Kraft und gesperrten Ringen, leere Formel). Aus der laufenden Seite gezogen.

## 4. Schnittstelle

`3d/index.html` legt vor allen Skripten `window.LeyRenderers = {}` an.
```js
const R = LeyRenderers[name](layerEl, { onEvent });   // layerEl = eigenes <div class="tlayer"> in #tdisc, von der Steuerung angelegt
await R.ready;            // Schriften, Texturen, GLB geladen
R.show(view, change);
R.destroy();              // gibt Texturen, Geometrien, Listener frei; leert nur layerEl
```
Der Renderer fasst nur seinen `layerEl` an, nie `#tdisc` selbst. Die Ebene füllt die Breite, Höhe nach Seitenverhältnis 1:1.
- `svg-renderer.js`: klassisches Skript, trägt `LeyRenderers.svg` ein.
- `three-renderer.js`: ES-Modul, importiert `three` über die Importmap und `engrave.js`, `materials.js` als ES-Module; trägt `LeyRenderers.three` ein und feuert `window.dispatchEvent(new Event('ley-three-ready'))`.
- CSS, das ein Renderer braucht, setzt er selbst per JS (`<style data-ley="three">`); `part_head.html` gehört A.
- Steuerung (A): `window.leyUseRenderer(name, {signal}) -> Promise` (signal: AbortSignal; wird abgebrochen, bevor der neue Renderer bereit ist, bleibt der alte, Nachtrag Phase 3). Legt eine neue Ebene an (zunächst unsichtbar, `visibility:hidden`, über der alten), baut den Renderer, wartet auf `ready`, zeigt die aktuelle Ansicht mit `init`, macht die neue Ebene sichtbar, zerstört die alte samt Ebene, setzt `#tdisc.dataset.renderer = name` und den Fokus auf denselben Ring wie vorher. Scheitert `ready`, wird die neue Ebene entfernt, die alte bleibt, das Promise wird abgelehnt. Beim Start ruft die Steuerung selbst `leyUseRenderer('svg')`.
- Laden von three, Zeitlimit 8 s und Bedingungen (Abschnitt 14) in `3d/src/loader.js` (Orchestrator). `3d/build.py` (Orchestrator) setzt `3d/index.html` zusammen: Teile von A plus `window.LeyRenderers = {}`, `src/svg-renderer.js` vor dem Inline-Block, Importmap und `src/loader.js` vor `</body>`.
- Importmap: `"three": "./vendor/three/build/three.module.js"`, `"three/addons/": "./vendor/three/examples/jsm/"`. B legt three 0.187.0 genau so unter `3d/vendor/three/` ab.

## 5. Wann show kommt, und welches change

Die Steuerung ruft `show` **nach jedem Bedien-Ereignis** (`ring`, `center`, `radius`, `side`) genau einmal, auch wenn sich nichts ändert, und **darf jederzeit von sich aus** `show` rufen (Codex, Another name, Ton, Hebel der Unterseite, `tTurnSide` mit folgendem unfold). `detent` und `anim` lösen **kein** show aus.

Während ein Ring gezogen wird, gehört sein Winkel dem Renderer: ein ankommendes `show` stellt alle anderen Ringe, den gezogenen erst nach dem Loslassen.

| change | wann | was der Renderer tut | Dauer |
|---|---|---|---|
| `init` | erstes Zeichnen, Codex ohne Artwechsel, Wechsel des Renderers | alles neu, ohne Animation | 0 |
| `state` | Werte ändern sich ohne Bewegung (Name, Kraftzeile, spared, busy, other) | Werte setzen, Ringe sofort auf `sel` | 0 |
| `select` | Ring, Mitte, Radius gewählt | Ringe auf `sel` einrasten (Feder mit Überschwinger), Perle gleitet | Ring 0,32 s, Perle 0,7 s |
| `side` | Seite gewechselt | alle prop-Ringe gemeinsam auf `sel`, Marken tauschen, Ley-Linie und Edelstein silbern bei `now`, violett bei `then` | 0,6 s |
| `unfold` | Menge der Maß-Ringe ändert sich | bleibende Ringe gleiten vom alten zum neuen Radius, neue drehen sich verblassend herein (−40°, Maßstab 0,9 → 1), wegfallende verblassen | 0,55 s |
| `reconfigure` | Art wechselt | äußere Ringe (alle außer kind, form, dur) drehen weg und sinken ein (gestaffelt, gegenläufig), Austausch, neue kommen gegenläufig hoch mit Halt | **höchstens 1,6 s** |

**Jedes `show` außer `init` und `state` endet mit genau einem `anim {change, done:true}`**, auch bei Abbruch durch ein neues `show`, bei `reduceMotion` (sofort) und wenn der Tab im Hintergrund ist (Zeitgeber statt rAF als Rückfall). Die Steuerung setzt `busy` bei `reconfigure` und nimmt es bei `anim done` zurück, spätestens nach **2,5 s** von selbst.

Bei `reduceMotion`: kein Tween, jedes change zeichnet sofort den Endstand.

## 6. Ereignisse (Renderer → Steuerung), `onEvent(type, data)`

| type | data | Auslöser |
|---|---|---|
| `ring` | `{key, k, via:'drag'\|'tap'\|'key'}` | Ring losgelassen auf Feld k (Ziehen ab 3° Weg), Feld angetippt (unter 3°), Pfeiltaste |
| `center` | `{}` | Mitte angetippt oder Enter/Leertaste |
| `radius` | `{v}` | Radius-Feld (nur bei `center.area`) |
| `side` | `{side}` oder `{}` | Wort angetippt (mit side), Edelstein angetippt (ohne: umschalten) |
| `detent` | `{key, hi}` | **nur beim Ziehen durch den Nutzer**: Raste überfahren (`hi:false`), losgelassen (`hi:true`) |
| `anim` | `{change, done:true}` | siehe 5 |

**Wer klickt:** Der Renderer meldet `detent` nur beim Ziehen. Alle anderen Töne spielt die Steuerung selbst wie heute: hi-Tick bei Tastatur, Antippen, Mitte, Radius, Codex; Ratsche (alle 70 bis 80 ms) während side, unfold und reconfigure.

Bei `busy` meldet der Renderer keine Ereignisse und dunkelt Mitte und Radiusring ab (Deckkraft 0,35), die Ley-Linie pulsiert schnell (0,5 s, Deckkraft 0,35 bis 0,1). Sonst pulsiert die Ley-Linie langsam (3,2 s, bis 0,75), nicht bei reduceMotion.

## 7. Tastatur und aria

| Element | fokussierbar | role | Name | Wert | Tasten |
|---|---|---|---|---|---|
| Ring, nicht locked | ja, Reihenfolge von innen nach außen | slider | `ring.label` | `aria-valuemin 0, aria-valuemax n−1, aria-valuenow sel, aria-valuetext items[sel].name` | Pfeil rechts/unten +1, links/oben −1 (mit Umlauf) |
| Ring, locked | nein | (keine) | | | |
| Mitte | ja | switch | "spare myself" | `aria-checked spare` | Enter, Leertaste |
| Radiusfelder | nur bei area | radio | "radius 8 paces" | `aria-checked` | Enter, Leertaste |
| SHALL BE, AS IT IS | ja | radio | Wort | `aria-checked` | Enter, Leertaste |
| Edelstein | ja | switch | "what the rings set: shall be or as it is" | | Enter, Leertaste |

Bei busy: `aria-disabled="true"` an allen. Sichtbarer Fokus an jedem Element. three legt dafür unsichtbare, fokussierbare Stellvertreter (`<div>`) über die Leinwand, Fokusrahmen im 3D-Bild (Ring hell umrandet). Fokus bleibt nach unfold, reconfigure und Rendererwechsel auf demselben Ring (über `key`). Neu gegenüber heute, so gewollt: Pfeiltaste auf "read · sealed" springt zurück (heute bleibt der Ring stehen).

## 8. Gravur (C liefert, B ruft) — `3d/src/engrave.js`, ES-Modul

```js
export async function ready()                         // document.fonts.load für jede Familie mit Probetext aus den echten Glyphen; Zeitlimit 6 s, danach mit Rückfallschrift weiter und console.warn
export function ring(ring, {pxPerTU, maxW}) -> {color, height, w, h}
export function scale(view.scale, {pxPerTU}) -> {color, height, w, h}       // Annulus r0..r1, wie ring
export function radius(view.center, {pxPerTU}) -> {color, height, w, h}    // Radiusring r0..r1, vier Felder mit Beschriftung
export function text(str, {font, sizeTU, pxPerTU}) -> {color, height, w, h} // flache Inschrift (Name, Kraftzeile, spared/not spared, SHALL BE, AS IT IS)
```
- Streifen: **Canvas-x 0..w = u 0..1 = Winkel 0..360° im Uhrzeigersinn**, x = 0 genau bei 12 Uhr, also in der **Mitte von Feld 0**: Feld 0 wird umlaufend gezeichnet (halb am Anfang, halb am Ende), die Naht ist unsichtbar.
- **Canvas-y 0 = Außenkante, y = h = Innenkante.** three-Textur mit `flipY = true` (Vorgabe): v = 1 außen, v = 0 innen. Die Lathe-Geometrie von B hat v = 0 innen, v = 1 außen.
- Größe: `w = min(maxW, nächste Zweierpotenz von 2π·r1·pxPerTU)`, `h = max(64, nächste Zweierpotenz von (r1−r0)·pxPerTU·2)`. **Nachtrag Phase 3:** Die Textur muss beim Hochladen etwa isotrop sein (Texel je TU radial ≈ tangential), sonst wählt die GPU an den Bilddiagonalen eine zu grobe Mip-Stufe und die Inschriften verblassen. B skaliert die Höhe dafür vor dem Hochladen auf `np2((r1−r0)·w/(2π·r1))`, mindestens 32. B wählt `pxPerTU` (Desktop 4, Handy 2,5) und `maxW` (Desktop 4096, Handy 2048).
- `color`: sRGB, Grundton transparent (der Stein kommt aus dem Material), Gravur dunkel; `height`: Graustufe linear, Mittelgrau 0,5 = Oberfläche, dunkler = eingeschnitten. Die Bump-Stärke setzt D im Material.
- Inhalt je Ring nach Anhang B. **Nicht** in der Textur: gewählt, other, locked, busy, Fokus (macht B).
- Neu backen, wenn sich `items` oder `n` ändern (Artwechsel, neuer Maß-Ring). Ändern sich nur r0/r1 (unfold), streckt B die vorhandene Textur und backt nach Ende der Animation einmal neu. Nach dem Hochladen gibt B die Canvas-Referenzen frei, auf `destroy` und Neubacken `dispose()`.
- Schriften selbst gehostet unter `3d/fonts/` (npm @fontsource, Teilmengen, woff2), nicht Google Fonts.

## 9. Material (D liefert, B setzt ein) — `3d/src/materials.js`, ES-Modul

```js
export function create(THREE, renderer, variant = 'a') -> {
  envMap, toneMapping, toneMappingExposure,
  marble,                        // Platte
  ringStone({color, height}),    // Ringe: Marmor + Gravurtexturen, setzt bumpScale
  moonsilver,                    // Rahmen, Kanten, Ley-Linie-Fassung, Sigille
  inlay,                         // dunkler Einlegestein der Mitte
  gold,                          // Perle, Lehrling/Magister-Marken
  leyGlow, leyGlowNow,           // Ley-Linie und Edelstein, then (violett) / now (silbern)
  selectGlow                     // Glimmen des gewählten Feldes unter der Ley-Linie
}
```
Varianten `a`, `b`, `c` für Seekers Wahl; nach der Wahl Standard. Keine Echtzeit-Schatten, kein Bloom. Pixelverhältnis höchstens 2 (setzt B).

## 10. Feste Teile aus Blender (E) — `3d/assets/`

GLB `3d/assets/tablett.glb`, Y oben, 1 Einheit = 1 cm, Ursprung im Scheibenmittelpunkt auf der Plattenoberseite (y = 0). Keine Draco- oder meshopt-Kompression, Texturen im Prototyp als WebP im GLB (KTX2 später, eigener Schritt). Objektnamen mit Präfix `tab_`, Maße aus Anhang A. **Nicht im GLB:** Ley-Linie, Edelstein (hängen von `outerR` ab, baut B), Skalengravur (Laufzeit von C), Ringe. Ringprofil `3d/assets/tab_ringprofil.json`: `{"points": [[x, y], ...]}`, x 0..1 über die Ringbreite (innen → außen), y Höhe in cm ab Plattenoberseite, geschlossen, im Uhrzeigersinn im Querschnitt; dazu `"topY"` (Höhe der Lauffläche). Bis das GLB freigegeben ist, baut B die festen Teile als einfache Geometrie nach Anhang A.

## 11. Dateien und wem sie gehören

| Datei | Besitzer |
|---|---|
| `3d/CONTRACT*.md`, `3d/index.html`, `3d/build.py`, `3d/README.md`, `3d/tests/probe.py`, `3d/src/fixtures.json`, `3d/src/*_line.txt` | Orchestrator |
| `3d/src/script.js`, `3d/src/part_head.html`, `3d/src/part_tail.html`, `3d/src/svg-renderer.js` | A |
| `3d/src/loader.js` | Orchestrator |
| `3d/src/three-renderer.js`, `3d/vendor/**`, `3d/tests/three-test.html` | B |
| `3d/src/engrave.js`, `3d/fonts/**`, `3d/tests/engrave-test.html` | C |
| `3d/src/materials.js`, `3d/lookdev/**`, `3d/textures/**` | D |
| `3d/blender/**`, `3d/assets/**` | E |

Dazu gehören jedem Agenten Hilfsdateien `3d/tests/<Buchstabe>_*` (z. B. `3d/tests/b_stub.js`). Lesen darf jeder alles, insbesondere `3d/src/script.js` und `3d/src/part_head.html` als Vorlage für das heutige Aussehen. Schreiben nur in eigene Dateien. Wer etwas in einer fremden Datei braucht, schreibt es in seinen Bericht. Testseiten laufen über `python3 -m http.server` (fetch der Testdaten), nicht über file://.

## 12. Abnahme

- Alle neun Proben grün in beiden Renderern: `python3 3d/tests/probe.py <url>?r=svg --renderer svg` und `<url>?r=three --renderer three`. Die Probe wartet, bis `#tdisc[data-renderer]` dem gewünschten Renderer entspricht, und bricht sonst ab.
- Desktop zuerst: 1920 × 1080 und 1366 × 768. Handy (390 px) nur Rauchtest: lädt, bedienbar, keine Fehler.
- Keine Konsolenfehler.
- Rückfall ohne WebGL und mit reduzierter Bewegung: SVG, voll bedienbar.
- Lesbarkeit bei 390 px: siehe 13.

## 13. Lesbarkeit (entschieden: Desktop)

Ziel ist der Desktop. Bei 1366 px Breite ist die Scheibe heute etwa 800 px breit, gut 1 px je TU; Inschriften (8,6 TU) werden rund 9 px hoch. Kriterium für den three-Renderer: **Inschriften der Ringe mindestens 9 CSS-px hoch bei 1366 × 768**, Glyphen mindestens 18 px, die ganze Scheibe samt Name und Kraftzeile passt bei 1920 × 1080 ohne Scrollen ins Fenster. Kamera fast senkrecht von oben (Neigung höchstens 12°), enges Sichtfeld (FOV um 20°), damit die Ringe außen nicht verzerren. Am Handy keine Sonderlösung.

## 14. Wahl des Renderers

`loader.js` lädt three nur, wenn WebGL2 verfügbar ist, `prefers-reduced-motion` nicht gesetzt ist und die Adresse nicht `?r=svg` enthält. `?r=three` erzwingt den Versuch (auch bei reduzierter Bewegung). Scheitert three (Fehler, Zeitlimit 8 s), bleibt SVG stehen, mit `console.warn`, nicht `console.error`. Bis three bereit ist, zeigt SVG die Scheibe.

## Anhang A: feste Lage (TU, 1 TU = 1/19 cm)

| Teil | Lage heute (SVG) | GLB-Name |
|---|---|---|
| Platte | Quadrat 754 × 754 (Rand 3), Ecken r 30; gestrichelter Innenrahmen 728 × 728, Ecken r 20 | `tab_platte` (Dicke 47 TU = 2,5 cm, Oberseite y 0) |
| Rahmen | heute keiner; muss außerhalb von Name (Mitte y −334) und Kraftzeile (y +352) bleiben | `tab_rahmen` höchstens 20 TU breit (1,05 cm), Höhe 19 TU (1 cm) |
| Pilaster | heute keine auf der Platte | `tab_pilaster` 20 TU breit, 23 TU hoch (1,2 cm), sitzt auf dem Rahmen; B setzt 4 Kopien (Seitenmitten) |
| Eckmonde | Mondsicheln bei (±294, −276) und (±294, +276) vom Mittelpunkt, Breite 32 | Relief in `tab_platte` oder als Gravur von B |
| Scheibenbett | Körper r 298 | `tab_scheibenbett` r 300, Tiefe 6 TU (0,3 cm) |
| Skala | Annulus r 266 bis 298, Teilung log 1 bis 3000 über −150° bis +150°; Mondsicheln bei 170° und 190° (r 288) | `tab_skala` r 266 bis 298, Höhe 9 TU (0,5 cm), ohne Gravur |
| Perle | auf r 282, Radius 9 | `tab_perle` r 9 (0,47 cm) |
| Radiusring | r 56 bis 74, vier Felder je 90° (Mitte bei 0°, 90°, 180°, 270°, Lücke 3° je Seite) | Laufzeit (B, Gravur C) |
| Mitte | Pool r 52 (dunkel), innerer Ring r 46 | `tab_stein` r 52, Höhe 8 TU (0,4 cm) |
| Sigille | Sichel-Schale, offener Ring, Tropfen; Maßstab 0,68 einer Figur von etwa 80 × 66 TU, Mitte 6 TU über Mittelpunkt | `tab_emblem`, innerhalb r 40 |
| Ley-Linie | von r 76 bis outerR + 2 bei 0° | B |
| Edelstein | Raute, Spitze bei outerR + 12, 18 breit, 20 hoch | B |
| SHALL BE / AS IT IS | Bogen r 290, SHALL BE von −17° bis −2°, AS IT IS von +2° bis +17° | B, Gravur C |
| Name | Mitte bei y −334 (oben), Cinzel/Cormorant 24 TU | B, Gravur C |
| Kraftzeile | Mitte bei y +352 (unten), gold | B, Gravur C |

## Anhang B: Gravur je Ring (wie heute)

- Ring: Außen- und Innenkante als feine Linie; zwischen den Feldern ein radialer Trennstrich bei `k·step − step/2`.
- Glyphe (falls nicht leer und nicht labelOnly): bei Radius `r0 + 0,66·w`, bei thin in der Mitte; aufrecht, Oberkante nach außen; Schrift Noto Sans Math → Noto Sans Symbols 2 → Noto Music.
- Inschrift (`short`, Versalien, Zeichenabstand 0,06 bis 0,12 em) entlang des Bogens, zentriert im Feld: bei Radius `r0 + 0,2·w`, bei labelOnly bei `Mitte − 3`; keine Inschrift bei thin. Schrift Cinzel 600.
- Schriftgrößen (TU): Glyphen dens/amt/temp 19, move 16, form/dur 17; Inschriften dens/amt/temp/form/dur 8,6, kind 9,5, Maß-Ringe 9 (Zeichenabstand 0,12 em).
- Versiegelte Felder: Inschrift blasser (#a39cb6 statt #6b6480).
- Skala: Teilstriche bei 1..9 × 10^d bis 3000, Hauptstriche bei 1 und 3 (Länge 10, sonst 6), Zahlen der Hauptstriche bei r0 + 20 (Cormorant 600, 15 TU); Marken Lehrling (30) und Magister (2500) als goldener Strich über die ganze Skalenbreite mit Wort bei r1 − 7 (Cinzel 9,5 TU).
- Farben heute (für die Gravur als Ton): Gravur #3a3150, Inschrift #6b6480, gewählt #4a2fb0 mit violettem Glimmen #9a84f0, Gold #94700f / Perle #e2bd5c.
