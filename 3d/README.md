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
| Material | Variante b: kühl, kräftigere Adern, poliertes Mondsilber | Seeker |
| Marmor | prozedural, Adern schwach (CC0 ambientCG Marble019 bleibt als Option `marble=cc0`) | Seeker |
| Pilaster | kanneliert (A) mit Mondsichel-Kapitell (B), beides kombiniert | Seeker |
| Ringprofil | A (feine Fase 0,035 cm, Stufe innen), nicht B, weil B innen 2 mm unter den Inschriften wegnimmt | Vorschlag übernommen, Seeker hat nicht widersprochen |
| Emblem | Sichel als Schale, offener Ring, Tropfen, wie von E geliefert | Vorschlag übernommen, Seeker hat nicht widersprochen |
| Blender | läuft in der Sandbox (bpy 4.2.23 LTS), Seekers PC nicht nötig | Orchestrator |
| Schriften | selbst gehostet (npm @fontsource, Teilmengen, 49 KB), ˄ ˅ aus Noto Sans, weil keine Symbolschrift sie hat | C |
| Gravur-Speicher | Höhe einkanalig (RedFormat), rund 62 MB mit Mipmaps am Desktop | B |
| Tone Mapping | ACES, Belichtung 0,95; RoomEnvironment gekippt gegen Deckenlampen-Spiegelung | D |
| KTX2 | nicht im Prototyp; `ktx2-encoder` (npm) läuft hier, `toktx` nicht | E |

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
