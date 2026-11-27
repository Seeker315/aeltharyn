"""B Phase 3: Bilder, Ausschnitte und Kontrastmessung der three-Testseite.
python3 3d/tests/b_p3.py [url] [ausgabeordner] [--swiftshader]"""
import asyncio, sys, json, os
from playwright.async_api import async_playwright
from PIL import Image
A = [a for a in sys.argv[1:] if not a.startswith('--')]
URL = A[0] if A else 'http://localhost:8131/tests/three-test.html'
OUT = A[1] if len(A) > 1 else '/home/claude/out/b3'
os.makedirs(OUT, exist_ok=True)
def lum(p):
    def c(v):
        v /= 255; return v / 12.92 if v <= .04045 else ((v + .055) / 1.055) ** 2.4
    return .2126 * c(p[0]) + .7152 * c(p[1]) + .0722 * c(p[2])
def contrast(im, x, y, hw=9, hh=5):
    box = im.crop((int(x - hw), int(y - hh), int(x + hw), int(y + hh))).convert('RGB')
    L = sorted(lum(p) for p in box.getdata())
    dark, bg = L[max(0, len(L) * 2 // 100)], L[len(L) * 85 // 100]
    return round((bg + .05) / (dark + .05), 2), round(bg ** (1/2.2) * 255), round(dark ** (1/2.2) * 255)
async def main():
    async with async_playwright() as p:
        args = ['--no-sandbox', '--ignore-gpu-blocklist'] + (['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] if '--swiftshader' in sys.argv else [])
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        res = {}
        for W, H in [(1920, 1080), (1366, 768)]:
            pg = await b.new_page(viewport={'width': W, 'height': H}); msgs = []
            pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
            pg.on('console', lambda m: msgs.append(m.type + ' ' + m.text) if m.type == 'error' else None)
            await pg.goto(URL); await pg.wait_for_function('window.T && T.ok', timeout=60000)
            await pg.evaluate('T.R._debug.freezePulse()'); await pg.wait_for_timeout(1500)
            res[f'{W} aniso'] = await pg.evaluate("[T.R._debug.renderer.capabilities.getMaxAnisotropy(), T.R._debug.renderer.extensions.has('EXT_texture_filter_anisotropic')]")
            for name, js, wait in [('start', None, 0), ('blizzard', "T.show(T.byCase('Blizzard'),'unfold')", 1500),
                                   ('arcane', "T.reconf('Arcane Missiles')", 2600), ('sidenow', "T.show(T.byCase('Frostbolt, side now'),'init')", 1500)]:
                if js: await pg.evaluate(js); await pg.wait_for_timeout(wait)
                f = f'{OUT}/{W}x{H}_{name}.png'; await pg.locator('#layer canvas').screenshot(path=f)
                if name in ('start', 'sidenow'):
                    pos = await pg.evaluate("""() => { const D = T.R._debug, v = T.cur, out = [];
                      for (const r of v.rings) { if (r.thin || r.locked) continue; const e = D.state.rings.get(r.key), st = 360 / r.n, w = r.r1 - r.r0;
                        const lr = (r.labelOnly ? (r.r0 + r.r1) / 2 - 3 : r.r0 + .2 * w) + 3;
                        for (let k = 0; k < r.n; k++) { const a = ((k * st + e.theta) % 360 + 360) % 360; const [x, y] = D.project(lr, a, D.top);
                          out.push({key: r.key, k, a: +a.toFixed(1), x, y, sel: k === r.sel}); } }
                      const S = (r, a) => D.project(r, a, D.top);
                      return {labels: out, cssW: D.cssW, top: S(200, 0), corner: D.projectXZ(360, -360, 0), frameTL: D.projectXZ(-360, -360, 0),
                        pilTop: D.projectXZ(0, -371, 1), pilLeft: D.projectXZ(-371, 0, 1), moon: D.projectXZ(294, -276, 0), gem: D.projectXZ(0, -(D.state.outerR + 3), .3)}; }""")
                    im = Image.open(f).convert('RGB'); s = pos['cssW'] / 1000
                    def crop(nm, c, w, h, z=2):
                        x, y = c; im.crop((int(x - w * s / 2), int(y - h * s / 2), int(x + w * s / 2), int(y + h * s / 2))).resize((int(w * s * z), int(h * s * z)), Image.LANCZOS).save(f'{OUT}/{W}_{name}_{nm}.png')
                    if name == 'start':
                        crop('oben', pos['top'], 420, 330); crop('ecke', pos['corner'], 200, 200, 3); crop('rahmen_ol', pos['frameTL'], 240, 120, 3)
                        crop('pilaster_oben', pos['pilTop'], 120, 60, 5); crop('pilaster_links', pos['pilLeft'], 60, 120, 5); crop('mond', pos['moon'], 80, 50, 5)
                        q = {}
                        for L in pos['labels']:
                            a = L['a']; d = min(abs(((a - t) + 180) % 360 - 180) for t in (45, 135, 225, 315)); top = abs(((a + 180) % 360) - 180)
                            bucket = 'gewählt (12 Uhr)' if L['sel'] else ('diagonal' if d < 14 else ('achse' if min(top, abs(((a - 90 + 180) % 360) - 180), abs(((a - 180 + 180) % 360) - 180), abs(((a - 270 + 180) % 360) - 180)) < 14 else None))
                            if not bucket: continue
                            c = contrast(im, L['x'], L['y'], 9 * s * 1.0, 4.5 * s * 1.0 + 1)
                            q.setdefault(bucket, []).append((L['key'], a, c))
                        res[f'{W} kontrast'] = {k: {'min': min(x[2][0] for x in v), 'median': sorted(x[2][0] for x in v)[len(v) // 2], 'n': len(v),
                                                    'grund/schrift (median)': sorted((x[2][1], x[2][2]) for x in v)[len(v) // 2]} for k, v in q.items()}
                        # Diagonale nah
                        dg = [L for L in pos['labels'] if abs(((L['a'] - 315) + 180) % 360 - 180) < 25 and L['key'] in ('dens', 'temp', 'form', 'dur')]
                        if dg: crop('diagonale', (dg[0]['x'], dg[0]['y']), 200, 140, 3)
                    else:
                        crop('oben', pos['top'], 420, 330); crop('edelstein', pos['gem'], 120, 90, 4)
            res[f'{W} memory'] = await pg.evaluate("(() => { const D = T.R._debug, i = D.renderer.info; return {texMB: +(D.texBytes/1048576).toFixed(1), textures: i.memory.textures, geometries: i.memory.geometries, calls: i.render.calls, tris: i.render.triangles}; })()")
            res[f'{W} konsole'] = msgs or 'keine Fehler'
            await pg.close()
        await b.close()
        print(json.dumps(res, indent=1, ensure_ascii=False))
asyncio.run(main())
