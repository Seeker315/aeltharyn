"""B: Bedienung, Lesbarkeit, Speicher, Bildrate der three-Testseite.
python3 3d/tests/b_interact.py [url] [--swiftshader]"""
import asyncio, sys, json, math, time
from playwright.async_api import async_playwright
URL = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8122/tests/three-test.html')

def evlog(log, start):
    return [l for l in log[start:]]

async def main():
    async with async_playwright() as p:
        args = ['--no-sandbox', '--ignore-gpu-blocklist']
        if '--swiftshader' in sys.argv: args += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        res = {}
        for W, H in [(1366, 768), (1920, 1080)]:
            pg = await b.new_page(viewport={'width': W, 'height': H}, device_scale_factor=1)
            await pg.goto(URL); await pg.wait_for_function('window.T && window.T.ok', timeout=30000); await pg.wait_for_timeout(300)
            for case in ['Frostbolt', 'Blizzard', 'Arcane Missiles']:
                await pg.evaluate(f"T.show(T.byCase('{case}'),'init')"); await pg.wait_for_timeout(300)
                m = await pg.evaluate("""() => { const D = T.R._debug, v = T.cur, top = D.top, out = {cssW: D.cssW, rings: []};
                  const px = (r, a, d) => { const p = D.project(r, a, top), q = D.project(r + d, a, top); return Math.hypot(p[0]-q[0], p[1]-q[1]); };
                  const L = {dens:8.6, amt:8.6, temp:8.6, form:8.6, dur:8.6, kind:9.5}, Gs = {dens:19, amt:19, temp:19, move:16, form:17, dur:17};
                  for (const r of v.rings) { const w = r.r1 - r.r0, lr = r.labelOnly ? (r.r0 + r.r1)/2 - 3 : r.r0 + .2*w, gr = r.thin ? (r.r0+r.r1)/2 : r.r0 + .66*w;
                    const ls = r.measure ? 9 : (L[r.key] || 8.6), gs = Gs[r.key] || 17;
                    const angs = [0, 90, 180, 270];
                    out.rings.push({key: r.key, inscr: r.thin ? null : Math.min(...angs.map(a => px(lr, a, ls))).toFixed(2),
                      glyph: (r.labelOnly || r.locked) ? null : Math.min(...angs.map(a => px(gr, a, gs))).toFixed(2)}); }
                  const cv = document.querySelector('#layer canvas').getBoundingClientRect();
                  const nm = D.projectXZ(0, -334 - 12, 0), fc = D.projectXZ(0, 352 + 12, 0);
                  out.canvas = [cv.top, cv.bottom, innerHeight]; out.nameTop = cv.top + nm[1]; out.forceBottom = cv.top + fc[1];
                  out.fitsNoScroll = out.forceBottom <= innerHeight && document.documentElement.scrollHeight <= innerHeight + 1;
                  out.forceVisible = out.forceBottom <= innerHeight;
                  return out; }""")
                res[f'{W}x{H} {case}'] = m
            if W == 1366:
                # ---- Bedienung ----
                await pg.evaluate("T.show(T.byCase('Frostbolt'),'init')"); await pg.wait_for_timeout(300)
                n0 = await pg.evaluate("T.LOG.length")
                async def scr(r, a):
                    return await pg.evaluate(f"(() => {{ const D = T.R._debug, c = document.querySelector('#layer canvas').getBoundingClientRect(), p = D.project({r}, {a}, D.top); return [c.left + p[0], c.top + p[1]]; }})()")
                # Ziehen am Ring temp (r 128..158) von 90° um +150° im Uhrzeigersinn, mit Bildratenzähler
                await pg.evaluate("window.__fr = 0; (function f(){ window.__fr++; window.__raf = requestAnimationFrame(f); })()")
                x, y = await scr(143, 90); await pg.mouse.move(x, y); await pg.mouse.down()
                t0 = time.time(); steps = 60
                for i in range(1, steps + 1):
                    x, y = await scr(143, 90 + 150 * i / steps); await pg.mouse.move(x, y); await pg.wait_for_timeout(16)
                fr = await pg.evaluate("window.__fr"); dt = time.time() - t0
                await pg.mouse.up(); await pg.evaluate("cancelAnimationFrame(window.__raf)")
                res['fps_drag_rafcounter'] = round(fr / dt, 1)
                await pg.wait_for_timeout(900)
                # Antippen: Feld 2 des Rings dens (sel 5 → θ = −300 ≡ 60) liegt bei 2·60 + 60 = 180°
                x, y = await scr(110, 180); await pg.mouse.click(x, y); await pg.wait_for_timeout(700)
                # Pfeiltaste
                await pg.focus('[data-ley="ring:form"]'); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(600)
                await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(600)
                focus_ok = await pg.evaluate("T.R._debug.state.focus && T.R._debug.state.focus.key")
                # Mitte, Edelstein, Wort, Radius
                x, y = await scr(10, 0); await pg.mouse.click(x, y); await pg.wait_for_timeout(500)
                x, y = await scr(259, 0); await pg.mouse.click(x, y); await pg.wait_for_timeout(900)
                x, y = await scr(289, 9); await pg.mouse.click(x, y); await pg.wait_for_timeout(900)
                await pg.evaluate("T.show(T.byCase('Frost Nova'),'unfold')"); await pg.wait_for_timeout(900)
                x, y = await scr(65, 90); await pg.mouse.click(x, y); await pg.wait_for_timeout(900)
                # gesperrt: Arcane Missiles, Ring temp ist locked → kein Ereignis
                await pg.click('#bReconf'); await pg.wait_for_timeout(2600)
                x, y = await scr(135, 90); await pg.mouse.click(x, y); await pg.wait_for_timeout(400)
                await pg.click('#bReconf'); await pg.wait_for_timeout(2600)
                await pg.click('#bUnfold'); await pg.wait_for_timeout(1000)
                await pg.click('#bUnfold'); await pg.wait_for_timeout(1000)
                await pg.click('#bTwice'); await pg.wait_for_timeout(1200)
                # Abbruch während reconfigure
                await pg.click('#bReconf'); await pg.wait_for_timeout(300); await pg.evaluate("T.show(T.byCase('Arcane Missiles'),'select')"); await pg.wait_for_timeout(1500)
                # busy: keine Ereignisse
                await pg.click('#bBusy'); await pg.wait_for_timeout(200); x, y = await scr(10, 0); await pg.mouse.click(x, y); await pg.wait_for_timeout(200); await pg.click('#bBusy'); await pg.wait_for_timeout(300)
                # reduceMotion
                await pg.click('#bReduce'); await pg.click('#bSide'); await pg.wait_for_timeout(100); await pg.click('#bReduce')
                await pg.click("#bSide"); await pg.wait_for_timeout(2500)
                log = await pg.evaluate("T.LOG")
                res['log'] = log[n0:]
                res['focus_after_keys'] = focus_ok
                # anim done genau einmal je show
                shows, bad = [], []
                for l in log:
                    parts = l.split()
                    if len(parts) > 2 and parts[1] == 'show': shows.append([parts[2], 0, float(parts[0]), None])
                    if '← anim' in l and shows:
                        # dem ältesten offenen show zuordnen
                        for s in shows:
                            if s[0] not in ('init', 'state') and s[1] == 0: s[1] = 1; s[3] = float(l.split()[0]) - s[2]; break
                        else: bad.append('anim ohne show: ' + l)
                for s in shows:
                    if s[0] not in ('init', 'state') and s[1] != 1: bad.append(f'show {s[0]} ohne anim')
                res['anim_check'] = bad or 'ok: genau ein anim done je show'
                res['anim_durations'] = [(s[0], round(s[3], 3)) for s in shows if s[3] is not None]
                # Speicher
                res['memory'] = await pg.evaluate("""(() => { const D = T.R._debug, i = D.renderer.info; return {geometries: i.memory.geometries, textures: i.memory.textures, programs: i.programs.length,
                  texMB_canvas: +(D.texBytes / 1048576).toFixed(1), drawCalls: i.render.calls, triangles: i.render.triangles, pxPerTU: D.pxPerTU, maxW: D.maxW}; })()""")
                # destroy und neu
                await pg.click('#bRe'); await pg.wait_for_timeout(2500)
                res['after_rebuild_layer_children'] = await pg.evaluate("document.getElementById('layer').children.length")
            await pg.close()
        await b.close()
        print(json.dumps(res, indent=1, ensure_ascii=False))
asyncio.run(main())
