# Vertrag: Leywielder-Tablett, Logik und Darstellung getrennt

Stand 27.11.2026, Phase 0. Gilt für alle Teile unter `/3d/`. Die Seite im Repo-Wurzelordner (`index.html`) bleibt unangetastet, bis Seeker den Prototyp freigibt.

## 1. Grundsatz

Die Logik (Zustand `Z`, `T.side`, `gFormula`, `run`, `tResult`, Codex, Klang) bleibt in `script.js`. Sie heißt hier **Steuerung**. Die Steuerung baut bei jeder Änderung ein reines Datenobjekt, die **Ansicht** (`TabletView`), und gibt es dem **Renderer**. Der Renderer zeichnet nur und meldet Bedienung als **Ereignisse** zurück. Er entscheidet nie, ob eine Stellung gilt.

Zwei Renderer erfüllen denselben Vertrag:
- `svg`: die heutige Zeichenschicht (renderTablet, tRingSvg, tBindRing, tUnfold, tReconfigure, tCenter, tTurnSide, tMarkOn, tScaleSvg, tSigil, tDials), herausgelöst, Verhalten identisch.
- `three`: three.js-Renderer (WebGL2).

Was außerhalb der Scheibe liegt (Formel oben, Namensplatte, Kraft, Klartext, Emotes, Unterseite, Codex-Leiste, Kopfzeile), bleibt HTML und gehört der Steuerung.

## 2. Maßeinheit

**TU** (tablet unit) = eine Einheit des heutigen SVG-viewBox `0 0 760 760`. Mittelpunkt (380, 380). Alle Radien im Vertrag sind TU, gemessen vom Mittelpunkt.
- Für 3D: **1 TU = 1/19 cm** (760 TU = 40 cm Platte). Renderer und Blender rechnen mit `cm = TU / 19`.
- Feste Maße heute: Platte 754 TU (Rand 3), Mulde/Scheibe r 298, Skala r 266 bis 298, Radiusring r 56 bis 74, Mitte (Pool) r 52, Ringe ab r 76 bis höchstens 264. Ley-Linie von r 76 bis `outerR + 2`, Edelstein am Kopf bei `outerR + 12`.
- Winkel in Grad, 0 = oben (12 Uhr, unter der Ley-Linie), im Uhrzeigersinn positiv. Feld k eines Rings mit n Feldern sitzt im Ring bei `k·360/n`; ist Feld k gewählt, steht der Ring auf `-k·360/n`, das Feld also unter der Ley-Linie.

## 3. Die Ansicht (Steuerung → Renderer)

```js
TabletView = {
  side: 'then' | 'now',          // 'then' = Shall be, 'now' = As it is
  busy: false,                   // true, solange die Steuerung keine Eingabe will
  outerR: 264,                   // Außenkante des äußersten Rings (TU)
  rings: [ Ring, ... ],          // von innen nach außen
  center: { spare: true, area: false, rad: 2, r0: 56, r1: 74, pool: 52,
            options: [ {v:1, label:'4 paces'}, ... {v:4, label:'16 paces'} ] },
  force:  { vanyr: 8, angle: -23.4, label: '8 vanyr · about 27 mana' },   // angle = tScaleA(vanyr)
  plate:  { name: 'Frostbolt' },  // eingravierter Name oben auf der Platte
  scale:  { max: 3000, marks: [ {v:30, label:'apprentice'}, {v:2500, label:'magister'} ] }
}
Ring = {
  key: 'kind'|'dens'|'amt'|'temp'|'move'|'form'|'dur'|'dist'|'reps'|'breaths'|'key',
  label: 'How gathered',          // für aria-label
  r0, r1,                         // Innen- und Außenradius (TU), schon fertig gelayoutet
  n,                              // Anzahl Felder
  items: [ {id, glyph, name, sealed} ],   // glyph darf '' sein; sealed = versiegelt (Read)
  sel,                            // gewähltes Feld 0..n-1
  other,                          // Feld der anderen Seite (Punkt-Marke) oder null
  measure, locked, prop, thin, labelOnly   // Darstellungs-Hinweise wie heute im SVG
}
```
Reale Beispiele: `3d/src/fixtures.json` (Start und alle neun Codex-Werke, aus der laufenden Seite gezogen).

Die Steuerung baut die Ansicht mit `tView()` aus `tRingsAll()`, `tGet`, `Z`, `T.side`, `TB`, `tScaleA`, `wKnown`/`tNames`.

## 4. Renderer-Schnittstelle

```js
const R = LeyRenderers[name](containerEl, { reduceMotion, onEvent });
await R.ready;                 // Schriften, Texturen, GLB geladen
R.show(view, change);          // zeichnen bzw. animieren; change siehe 5.
R.destroy();
```
`LeyRenderers` ist ein globales Objekt; `svg-renderer.js` trägt `svg` ein, `three-renderer.js` (ES-Modul) trägt `three` ein und feuert danach `window.dispatchEvent(new Event('ley-three-ready'))`.

Regel: Nach jedem Ereignis antwortet die Steuerung mit genau einem `show(...)`, auch wenn sich nichts ändert. Der Renderer stellt sich dann auf `view.rings[i].sel`. So springt ein Ring auf versiegeltem Feld (Read) zurück, ohne dass der Renderer davon weiß.

## 5. Änderungsarten (`change`) und Animationen

| change | wann | was der Renderer tut | Dauer heute (SVG) |
|---|---|---|---|
| `'init'` | erstes Zeichnen, Codex ohne Artwechsel | alles neu, ohne Animation | 0 |
| `'select'` | Ring gedreht, Radius, Mitte, Kraft | Ringe auf `sel` einrasten (kürzester Weg, Feder mit Überschwinger), Perle zur neuen Kraft gleiten | 0,32 s Ring, 0,7 s Perle |
| `'side'` | Umschalter Shall be / As it is | alle `prop`-Ringe gemeinsam auf `sel` drehen, Marken `other` tauschen, Ley-Linie und Edelstein silbern (`now`) oder violett (`then`) | 0,6 s |
| `'unfold'` | Menge der Maß-Ringe ändert sich | bleibende Ringe gleiten vom alten zum neuen Radius, neue Ringe drehen sich verblassend herein (−40°, Maßstab 0,9 → 1), wegfallende verblassen | 0,55 s |
| `'reconfigure'` | Art wechselt (a thing / free force) | äußere Ringe (alle außer kind, form, dur) drehen weg und sinken ein (gestaffelt, gegenläufig), Austausch, neue kommen gegenläufig hoch mit Halt; währenddessen `busy` | etwa 1,6 s |

Ein `show` darf ankommen, während eine Animation läuft: der Renderer bricht sauber ab und landet auf dem neuen Ziel. Ausnahme `reconfigure`: Die Steuerung schickt währenddessen nichts (busy).

Bei `reduceMotion` gibt es keine Animation: jedes `change` zeichnet sofort den Endstand.

Rastklick: Der Renderer meldet beim Überfahren einer Raste `detent` (leise) und beim Einrasten `detent` mit `hi:true`. Den Ton spielt die Steuerung (`tTick`), nicht der Renderer.

## 6. Ereignisse (Renderer → Steuerung), über `onEvent(type, data)`

| type | data | Auslöser |
|---|---|---|
| `ring` | `{key, k, via:'drag'|'tap'|'key'}` | Ring losgelassen auf Feld k, Feld angetippt, oder Pfeiltaste |
| `center` | `{}` | Mitte (der Wirkende) angetippt: verschonen an/aus |
| `radius` | `{v}` | Radius-Feld 1..4 gewählt (nur wenn `center.area`) |
| `side` | `{side}` oder `{}` | Worte SHALL BE / AS IT IS angetippt (mit side), Edelstein angetippt (ohne: umschalten) |
| `detent` | `{key, hi}` | Raste überfahren / eingerastet |
| `anim` | `{change, done:true}` | Animation fertig (die Steuerung nimmt danach busy zurück) |

Tastatur: Jeder Ring ist einzeln fokussierbar (SVG: tabindex am Ring; three: unsichtbare Fokus-Stellvertreter über der Leinwand, gleiche Reihenfolge und aria-label). Pfeil rechts/unten = +1, links/oben = −1, Enter/Leertaste auf Mitte, Radius und Edelstein. Fokus bleibt nach `reconfigure` und `unfold` auf demselben Ring.

## 7. Wahl des Renderers

`3d/index.html` lädt die Steuerung und `svg-renderer.js` immer. three wird nur geladen, wenn
WebGL2 verfügbar ist, `prefers-reduced-motion` nicht gesetzt ist und die Adresse nicht `?r=svg` enthält. `?r=three` erzwingt three (zum Prüfen). Scheitert three beim Laden (Fehler, Zeitüberschreitung 8 s), bleibt SVG stehen. Bis three bereit ist, zeigt SVG die Scheibe (kein leerer Platz).

## 8. Gravur (C liefert, B ruft)

```js
await LeyEngrave.ready();                        // Schriften sicher geladen (document.fonts.load je Familie und Probe-Glyphe)
LeyEngrave.ring(ring, {pxPerTU}) -> {color: HTMLCanvasElement, height: HTMLCanvasElement, w, h}
LeyEngrave.center(view.center) / .scale(view.scale) / .text(str, {font, sizeTU}) -> gleiche Form
```
Streifen: u läuft einmal um den Umfang (u = 0 bei Winkel 0, im Uhrzeigersinn), v von Innen- (0) zu Außenkante (1), nahtlos über u. Inhalt wie das SVG heute: Trennstriche zwischen Feldern, Glyphe (aufrecht, nach außen zeigend), Inschrift entlang des Bogens, versiegelte Felder blasser. Höhe: hell = erhaben, dunkel = eingeschnitten. Streifenbreite nach Umfang gestaffelt, Zweierpotenz, innen schmal, außen höchstens 4096. Gewählt/other/locked sind **nicht** in der Textur (die ändern sich ständig): das macht der Renderer (Glimmen unter der Ley-Linie, Marken als kleine Einlagen, gedämpftes Material).

## 9. Material (D liefert, B setzt ein)

```js
LeyMaterials.create(THREE, renderer, variant) -> { env, marble, ringStone(colorTex, heightTex), moonsilver, inlay, gold, leyGlow, toneMapping, exposure }
```
Varianten `a`, `b`, `c` für Seekers Wahl. Nach der Wahl wird eine Variante zum Standard.

## 10. Feste Teile aus Blender (E)

GLB `3d/assets/tablett.glb`, Y oben, 1 Einheit = 1 cm, Ursprung im Scheibenmittelpunkt auf der Plattenoberseite. Objektnamen mit Präfix `tab_` nach der Übergabe-Liste. Maße abgeleitet aus TU (Abschnitt 2), nicht aus der Übergabe-Tabelle, wo sie abweichen (Skala dort 15,5 bis 17 cm, hier 14,0 bis 15,7 cm). Ringprofil `3d/assets/tab_ringprofil.json`: Punktliste `[[x, y], ...]` im Querschnitt, x 0..1 über die Ringbreite (innen nach außen), y Höhe in cm, im Uhrzeigersinn geschlossen. Bis das GLB freigegeben ist, baut B Platte und feste Teile als einfache Geometrie.

## 11. Dateien und wem sie gehören

| Datei | Besitzer |
|---|---|
| `3d/CONTRACT.md`, `3d/index.html`, `3d/build.py`, `3d/README.md` | Orchestrator |
| `3d/src/script.js`, `3d/src/part_head.html`, `3d/src/part_tail.html`, `3d/src/svg-renderer.js` | A (Trennung) |
| `3d/src/three-renderer.js`, `3d/vendor/**`, `3d/tests/three-test.html` | B (three) |
| `3d/src/engrave.js`, `3d/fonts/**`, `3d/tests/engrave-test.html` | C (Gravur) |
| `3d/src/materials.js`, `3d/lookdev/**` | D (Lookdev) |
| `3d/blender/**`, `3d/assets/**` | E (Blender) |
| `3d/src/fixtures.json`, `3d/src/*_line.txt`, `3d/tests/probe.py` | Orchestrator, nur lesen |

Niemand fasst fremde Dateien an. Wer etwas von einer fremden Datei braucht, schreibt es in seinen Bericht.

## 12. Abnahme je Teil

- Alle neun Proben grün (`3d/tests/probe.py`), in beiden Renderern: Frostbolt 8, Fireball 9, Frost Nova 16, Blizzard 96, Arcane Missiles 25.5, Conjure Water 12, Water to ice 4, Kindle a candle 2, Sharpen a blade 8.
- Keine Konsolenfehler.
- Lesbarkeit bei 390 px Breite: Glyphen und Inschriften der Ringe erkennbar.
- Rückfall ohne WebGL und mit reduzierter Bewegung: SVG, voll bedienbar.
