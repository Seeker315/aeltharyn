"""B Runde 4 (Staffel, Kamera 22/32, Parallaxe): Bilder, Bögen, Lesbarkeit.
python3 3d/tests/b_p4.py [url] [ausgabeordner]"""
import asyncio, sys, json, os, base64
from playwright.async_api import async_playwright
from PIL import Image, ImageDraw
A = [a for a in sys.argv[1:] if not a.startswith('--')]
URL = A[0] if A else 'http://localhost:8131/tests/three-test.html'
OUT = A[1] if len(A) > 1 else '/home/claude/out/b4'
os.makedirs(OUT, exist_ok=True)
LEG = """() => { const D = T.R._debug, v = T.cur, S = D.state, out = {};
  const px = (r, a, d, y) => { const p = D.project(r, a, y), q = D.project(r + d, a, y); return Math.hypot(p[0] - q[0], p[1] - q[1]); };
  const L = {dens:8.6, amt:8.6, temp:8.6, form:8.6, dur:8.6, kind:9.5};
  for (const [nm, angs] of [['oben', [0]], ['seitlich', [90, 270]], ['unten', [180]]]) { let m = 1e9, mk = '';
    for (const r of v.rings) { if (r.thin) continue; const e = S.rings.get(r.key), w = r.r1 - r.r0, lr = r.labelOnly ? (r.r0 + r.r1) / 2 - 3 : r.r0 + .2 * w;
      const ls = r.measure ? 9 : (L[r.key] || 8.6); for (const a of angs) { const val = px(lr, a, ls, D.top + e.lift); if (val < m) { m = val; mk = r.key; } } }
    out[nm] = [+m.toFixed(2), mk]; }
  return out; }"""
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--ignore-gpu-blocklist'])
        res = {}
        for W, H in [(1920, 1080), (1366, 768)]:
            pg = await b.new_page(viewport={'width': W, 'height': H}); msgs = []
            pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
            pg.on('console', lambda m: msgs.append(m.type + ' ' + m.text) if m.type == 'error' else None)
            await pg.goto(URL); await pg.wait_for_function('window.T && T.ok', timeout=60000)
            await pg.evaluate('T.R._debug.freezePulse()'); await pg.wait_for_timeout(1500)
            res[f'{W} lesbarkeit Frostbolt'] = await pg.evaluate(LEG)
            await pg.locator('#layer canvas').screenshot(path=f'{OUT}/{W}x{H}_start.png')
            await pg.evaluate("T.show(T.byCase('Blizzard'),'unfold')"); await pg.wait_for_timeout(1800)
            res[f'{W} lesbarkeit Blizzard'] = await pg.evaluate(LEG)
            await pg.locator('#layer canvas').screenshot(path=f'{OUT}/{W}x{H}_blizzard.png')
            await pg.evaluate("T.show(T.byCase('Frostbolt, side now'),'init')"); await pg.wait_for_timeout(1500)
            await pg.locator('#layer canvas').screenshot(path=f'{OUT}/{W}x{H}_sidenow.png')
            if W == 1920:
                await pg.evaluate("T.show(T.byCase('Frostbolt'),'init')"); await pg.wait_for_timeout(1500)
                # Nahaufnahme der Staffel schräg (eigene Kamera)
                for nm, pos, tgt in [('nah_staffel_schraeg', [5.5, 4.0, 9.5], [0, .3, 1.5]), ('nah_staffel_oben', [-6, 6.5, -2], [0, .3, -7])]:
                    url = await pg.evaluate("""([pos, tgt]) => { const D = T.R._debug, THREE = D.THREE, c = new THREE.PerspectiveCamera(40, 1, .1, 200);
                      c.position.set(...pos); c.lookAt(...tgt); D.renderer.render(D.scene, c); return D.renderer.domElement.toDataURL('image/png'); }""", [pos, tgt])
                    open(f'{OUT}/{nm}.png', 'wb').write(base64.b64decode(url.split(',')[1]))
                await pg.evaluate("T.R._debug.renderer.render(T.R._debug.scene, T.R._debug.camera)")
                # Parallaxe über echte Mausbewegung
                box = await pg.locator('#layer canvas').bounding_box(); shots = []
                for nm, fx, fy in [('links oben', .08, .08), ('Mitte', .5, .5), ('rechts unten', .92, .92)]:
                    await pg.mouse.move(box['x'] + box['width'] * fx, box['y'] + box['height'] * fy, steps=4); await pg.wait_for_timeout(1500)
                    f = f'{OUT}/parallaxe_{nm.replace(" ", "_")}.png'; await pg.locator('#layer canvas').screenshot(path=f); shots.append((nm, f))
                    res[f'parallaxe {nm}'] = await pg.evaluate("(() => { const P = T.R._debug.par; return [+(P.x*57.3).toFixed(2), +(P.y*57.3).toFixed(2), P.moving]; })()")
                # Renderzähler: steht die Kamera still, wird nicht gerendert
                await pg.evaluate("(() => { const r = T.R._debug.renderer, o = r.render.bind(r); window.__n = 0; r.render = (...a) => { window.__n++; return o(...a); }; T.R._debug.state.lastInput -= 30; })()")
                await pg.wait_for_timeout(2000); res['renders in 2 s still (nach Leerlauf)'] = await pg.evaluate('__n')
                await pg.mouse.move(box['x'] + 30, box['y'] + 30, steps=3); await pg.wait_for_timeout(1200); res['renders während Parallaxe 1,2 s'] = await pg.evaluate('__n')
                await pg.mouse.move(box['x'] - 50, box['y'] - 50); await pg.wait_for_timeout(1500)
                res['parallaxe nach Verlassen'] = await pg.evaluate("(() => { const P = T.R._debug.par; return [+(P.x*57.3).toFixed(2), +(P.y*57.3).toFixed(2)]; })()")
                ims = [Image.open(f).convert('RGB').resize((640, 640), Image.LANCZOS) for _, f in shots]
                sheet = Image.new('RGB', (640 * 3 + 20, 690), 'white'); d = ImageDraw.Draw(sheet)
                for i, (im, (nm, _)) in enumerate(zip(ims, shots)): sheet.paste(im, (i * 650, 40)); d.text((i * 650 + 10, 10), 'Zeiger ' + nm, fill='black')
                sheet.save(f'{OUT}/parallaxe.jpg', quality=90)
                # Vorher (kamera_vergleich A: 5/20) gegen nachher
                a = Image.open('/home/claude/shots/cam_t5_f20.png').convert('RGB'); n = Image.open(f'{OUT}/{W}x{H}_start.png').convert('RGB')
                a = a.resize((760, int(a.height * 760 / a.width)), Image.LANCZOS); n = n.resize((760, 760), Image.LANCZOS)
                sheet = Image.new('RGB', (1540, max(a.height, 760) + 40), 'white'); d = ImageDraw.Draw(sheet)
                sheet.paste(a, (0, 40)); sheet.paste(n, (780, 40)); d.text((10, 10), 'vorher: A, Neigung 5°, Sichtfeld 20°', fill='black'); d.text((790, 10), 'nachher: Neigung 22°, Sichtfeld 32°, Ringstaffel, Licht', fill='black')
                sheet.save(f'{OUT}/vorher_nachher.jpg', quality=90)
            res[f'{W} memory'] = await pg.evaluate("(() => { const D = T.R._debug, i = D.renderer.info; return {texMB: +(D.texBytes/1048576).toFixed(1), calls: i.render.calls, tris: i.render.triangles}; })()")
            res[f'{W} konsole'] = msgs or 'keine Fehler'
            await pg.close()
        await b.close()
        print(json.dumps(res, indent=1, ensure_ascii=False))
asyncio.run(main())
