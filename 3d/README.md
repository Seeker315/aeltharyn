# Leywielder-Tablett 3D (Prototyp)

Branch `3d-prototyp`. Die Seite im Wurzelordner bleibt unangetastet, bis Seeker freigibt.
Bauplan: `CONTRACT.md` (v2). Vorgänger: `CONTRACT-v1-2026-11-27.md`.

## Bauen und prüfen
- `python3 3d/build.py` setzt `3d/index.html` zusammen.
- `cd 3d && python3 -m http.server 8090`, dann `http://localhost:8090/index.html`.
- Renderer erzwingen: `?r=svg` oder `?r=three`. Material: `?v=a|b|c&veins=weak|mid|strong&marble=proc|cc0`.
- Proben: `python3 3d/tests/probe.py "http://localhost:8090/index.html?r=three" --renderer three` (und `?r=svg --renderer svg`).

## Entscheidungen (27.11.2026)
| Was | Entscheidung | Wer |
|---|---|---|
| Vertrag | v2 nach unabhängiger Prüfung (16 Befunde eingearbeitet) | Seeker gab frei |
| Zielgerät | Desktop. "Das ist für WoW-Spieler, die spielen am Computer, mobil wäre Spielerei." Handy muss laufen, wird nicht optimiert | Seeker |
| Lesbarkeit | Inschriften mindestens 9 px bei 1366 × 768, Kamera fast senkrecht (5°), FOV um 20° | Orchestrator nach Seeker |
| Tiefe (Nachtrag) | Seeker: "zu flach, man merkt nicht, dass es 3D ist". Kamera 15° geneigt, Sichtfeld 32°, Ringstaffel 0,08 cm je Ring mit dunklen Wänden und Kontaktkante, Maus-Parallaxe ±4°/±5°, Licht von links oben. Schrift oben 8,6 px (knapp unter 9, bewusst; 22° hätte 7,7 px). Einstellbar: `?tilt= &fov= &step=` | Seeker wählte 15° |
| Material | Variante b: kühl, kräftigere Adern, poliertes Mondsilber | Seeker |
| Marmor | prozedural, Adern schwach (CC0 ambientCG Marble019 bleibt als Option `marble=cc0`) | Seeker |
| Pilaster | kanneliert (A) mit Mondsichel-Kapitell (B), beides kombiniert | Seeker |
| Ringprofil | A (feine Fase 0,035 cm, Stufe innen), nicht B, weil B innen 2 mm unter den Inschriften wegnimmt | Vorschlag übernommen, Seeker hat nicht widersprochen |
| Emblem | Sichel als Schale, offener Ring, Tropfen, wie von E geliefert | Vorschlag übernommen, Seeker hat nicht widersprochen |
| Blender | läuft in der Sandbox (bpy 4.2.23 LTS), Seekers PC nicht nötig | Orchestrator |
| Schriften | selbst gehostet (npm @fontsource, Teilmengen, 49 KB), ˄ ˅ aus Noto Sans, weil keine Symbolschrift sie hat | C |
| Gravur-Speicher | Höhe einkanalig (RedFormat), rund 62 MB mit Mipmaps am Desktop | B |
| Tone Mapping | ACES, Belichtung 0,95; RoomEnvironment gekippt gegen Deckenlampen-Spiegelung | D |
| Tone Mapping (Nachtrag) | Neutral statt ACES: ACES drückt Weiß auf ~224, die Gravur kam nie über 7:1. Vergleich mit `?tm=aces` | Orchestrator nach Phase 3 |
| Gravurtextur | isotrope Texeldichte (Höhe vor dem Hochladen verkleinert), sonst verblassen Inschriften an den Diagonalen; 33 MB statt 55 MB | Orchestrator nach Phase 3 |
| Silber an Rahmen und Pilastern | dunklerer, rauerer Klon von Ds Mondsilber; das polierte spiegelte bei senkrechter Kamera weiß bzw. schwarz | B nach Phase 3 |
| Artifact | eigenes privates Artifact; three.js dort vom CDN jsdelivr (0.187.0), Modell als glTF-JSON, weil .glb nicht ausgeliefert wird | Orchestrator |
| KTX2 | nicht im Prototyp; `ktx2-encoder` (npm) läuft hier, `toktx` nicht | E |

## Prüfung Phase 3 (unabhängig, 27.11.)
Proben 9/9 in svg, three, ohne WebGL, mit reduzierter Bewegung. 13 Zustände in beiden Renderern gleich. Behoben danach: gewähltes Feld unlesbar unter der Ley-Linie, Inschriften an Diagonalen verblasst, Zeitlimit des Laders griff nicht, Rahmen überbelichtet mit schwarzer Kante, Pilaster weiß und wie fehlplatziert, Eckmonde ausgefranst, Skalenzahlen dünn (Mediävalziffern), Dauer-Rendern im Leerlauf, Edelstein bei "As it is" unsichtbar, Gravur grau in grau. Kontrast Gravur jetzt 8 bis 11:1 (SVG 8:1), gewähltes Feld 5:1 (SVG 6,6:1, offen).
Messwerte headless (Software-GPU, nur relativ): SVG bedienbar ab 0,5 bis 0,8 s, three ab 5,5 bis 6,4 s (SVG steht bis dahin). Echte GPU, Safari und Firefox nicht geprüft.

## Fallen (gesammelt)
- Umrüsten sperrt Klicks rund 1,6 s; Tests müssen danach warten.
- Renderer darf das Klickziel nicht während des Klicks ersetzen (sonst doppeltes Umschalten von spared); Steuerung erkennt Ereignisse über `composedPath()`.
- Pulsieren der Ley-Linie macht Screenshots zeitabhängig; zum Vergleichen anhalten.
- ˄ ˅ stehen in keiner Symbolschrift; ohne Noto Sans fällt der Browser still auf eine andere Schrift zurück.
- `LatheGeometry` nicht für Ringe: glättet Profilecken, erwartet andere Windung, u beginnt bei 6 Uhr.
- Ein Ringprofil darf nicht mit der Breite skaliert werden (Fase wächst mit): feste Fase in cm, nur die Lauffläche streckt sich (`pointsAnchored`).
- Bei senkrechter Kamera spiegelt alles die Deckenlampe der RoomEnvironment: Raum kippen.
- Headless (llvmpipe/swiftshader) sagt über Bildrate nichts; 2,6 fps dort, echte GPU nötig.
- Agenten auf festen Ports kollidieren; Ports frei wählen.
- Fehlende optionale Module erzeugen 404 in der Konsole, obwohl alles läuft.
- `Promise.race` bricht nichts ab: ohne Abbruchsignal wechselte three nach dem Zeitlimit trotzdem ein.
- Cormorant hat Mediävalziffern (eine "1" ist 0,39 em hoch): für Skalenzahlen Versalziffern (lnum) erzwingen.
- ˄ ˅ sind Modifikatorzeichen mit winziger Tinte: aus fetter Schrift und größer setzen.
- Anisotrope Gravurstreifen (radial viel dichter als tangential) verblassen an Bilddiagonalen, auch auf echten GPUs.
- `material.clone()` verliert `onBeforeCompile`-Eingriffe: beim Klonen mitnehmen.
- Poliertes Metall bei senkrechter Kamera spiegelt nur Decke (weiß) und Wände (schwarz): rauer und dunkler.
- ACES-Tone-Mapping drückt Weiß; für Schrift auf weißem Stein Neutral nehmen.
- Das claude.ai-Artifact liefert .glb nicht aus: glTF als JSON mit eingebettetem Puffer; Fremdbibliotheken vom erlaubten CDN statt als eigene Datei.
