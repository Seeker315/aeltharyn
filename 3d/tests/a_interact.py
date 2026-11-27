"""Bedienprobe des SVG-Renderers über die echte Seite (Agent A).
Ring ziehen, Feld antippen, Pfeiltasten auf jedem Ring, Mitte, Radius, Edelstein, SHALL BE / AS IT IS,
Umrüsten (a thing <-> free force) mit busy, Maß-Ring klappt aus und ein, Fokus; mit --reduce bei reduzierter Bewegung.
Aufruf: python3 a_interact.py http://localhost:8101/index.html?r=svg [--reduce]"""
import asyncio, sys, math
from playwright.async_api import async_playwright

WRAP = """async () => {
  window.__ev = []; window.__show = [];
  const orig = LeyRenderers.svg;
  LeyRenderers.svgspy = (el, o) => { const R = orig(el, {onEvent:(t, d) => { __ev.push([t, d, performance.now()]); o.onEvent(t, d); }});
    const s = R.show; R.show = (v, c) => { __show.push([c, performance.now()]); s(v, c); }; return R; };
  await leyUseRenderer('svgspy'); return document.querySelector('#tdisc').dataset.renderer; }"""

async def main(url, reduce):
    bad = 0
    def check(ok, msg):
        nonlocal bad; bad += not ok; print(('OK  ' if ok else 'FAIL'), msg)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 768}, reduced_motion='reduce' if reduce else 'no-preference')
        pg = await ctx.new_page(); msgs = []
        pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'Failed to load resource' not in m.text and msgs.append('CON ' + m.text))
        await pg.goto(url)
        await pg.wait_for_selector('#tdisc[data-renderer="svg"]', timeout=10000)
        check(await pg.evaluate(WRAP) == 'svgspy', 'Renderer mit Mithörer')
        D = '#tdisc .tlayer .tsvg'
        async def ev(): return await pg.evaluate("__ev.map(x => [x[0], x[1]])")
        async def clr(): await pg.evaluate("__ev.length = 0; __show.length = 0")
        async def shows(): return await pg.evaluate("__show.map(x => x[0])")
        async def attr(sel, a): return await pg.evaluate("([s, a]) => document.querySelector(s)?.getAttribute(a)", [sel, a])
        async def rot(key): return await pg.evaluate("k => document.querySelector(`#tdisc .tring[data-ring=\"${k}\"]`).style.transform", key)
        async def pt(r, a):
            await pg.evaluate("document.querySelector('#tdisc').scrollIntoView({block:'center'})"); await pg.wait_for_timeout(50)
            bx = await pg.evaluate(f"(() => {{ const b = document.querySelector('{D} svg').getBoundingClientRect(); return [b.left, b.top, b.width]; }})()")
            s = bx[2] / 760
            return bx[0] + (380 + r * math.sin(math.radians(a))) * s, bx[1] + (380 - r * math.cos(math.radians(a))) * s
        async def ring(key): return await pg.evaluate("k => { const g = document.querySelector(`#tdisc .tring[data-ring=\"${k}\"]`); const c = g.querySelector('.tband'); return {r1:+c.getAttribute('r'), r0:+g.querySelector('.tedge').getAttribute('r'), n:+g.dataset.n, on:+(g.querySelector('.tsec.on')||{dataset:{k:-1}}).dataset.k}; }", key)
        async def codex(name):
            if not await pg.locator('#tcodex').is_visible():
                await pg.click('[data-tcodex]'); await pg.wait_for_timeout(300)
            await pg.click(f'#tcodex button:text-is("{name}")'); await pg.wait_for_timeout(2200)
        await pg.evaluate("document.querySelector('#tdisc').scrollIntoView()")
        await codex('Frostbolt')

        # 1. Ring ziehen (dens, 6 Felder): zwei Rasten im Uhrzeigersinn = Feld sel-2
        R = await ring('dens'); mid = (R['r0'] + R['r1']) / 2; sel0 = R['on']
        await clr(); x, y = await pt(mid, 10); await pg.mouse.move(x, y); await pg.mouse.down()
        for a in range(12, 132, 6):
            x, y = await pt(mid, a); await pg.mouse.move(x, y); await pg.wait_for_timeout(15)
        await pg.mouse.up(); await pg.wait_for_timeout(800)
        e = await ev(); det = [d for t, d in e if t == 'detent']; rg = [d for t, d in e if t == 'ring']
        want = (sel0 - 2) % 6
        check(len(det) >= 2 and det[-1]['hi'] is True and all(not d['hi'] for d in det[:-1]), f'Ziehen: detent-Folge {[d["hi"] for d in det]}')
        check(len(rg) == 1 and rg[0]['via'] == 'drag' and rg[0]['k'] == want, f'Ziehen: ring {rg}, soll k {want}')
        R = await ring('dens'); check(R['on'] == want, f'Ziehen: Feld {R["on"]} gewählt')
        check(await shows() in (['select'], ['unfold']), f'Ziehen: ein show ({await shows()})')
        # 2. Feld antippen (temp, Feld 2 liegt bei Winkel 2*72 + Ringwinkel)
        T = await ring('temp'); midt = (T['r0'] + T['r1']) / 2
        a_ring = float((await rot('temp')).split('(')[1].split('deg')[0])
        await clr(); x, y = await pt(midt, 2 * 72 + a_ring); await pg.mouse.click(x, y); await pg.wait_for_timeout(600)
        e = await ev(); rg = [d for t, d in e if t == 'ring']
        check(rg == [{'key': 'temp', 'k': 2, 'via': 'tap'}] and not [1 for t, d in e if t == 'detent'], f'Antippen: {e}')
        check((await ring('temp'))['on'] == 2, 'Antippen: Feld 2 gewählt')
        # 3. Pfeiltasten auf jedem nicht gesperrten Ring
        keys = await pg.evaluate("[...document.querySelectorAll('#tdisc .tring[tabindex]')].map(g => g.dataset.ring)")
        order = await pg.evaluate("[...document.querySelectorAll('#tdisc .tring')].map(g => g.dataset.ring).reverse()")
        check(keys == [k for k in reversed(await pg.evaluate("[...document.querySelectorAll('#tdisc .tring[tabindex]')].map(g => g.dataset.ring)"))][::-1], 'fokussierbare Ringe')
        for k in [k for k in order if k in keys and k != 'kind']:
            g = f'#tdisc .tring[data-ring="{k}"]'
            n = int(await attr(g, 'aria-valuemax')) + 1; v0 = int(await attr(g, 'aria-valuenow'))
            await pg.focus(g); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(750)
            v1 = int(await attr(f'#tdisc .tring[data-ring="{k}"]', 'aria-valuenow'))
            await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(750)
            v2 = int(await attr(f'#tdisc .tring[data-ring="{k}"]', 'aria-valuenow'))
            foc = await pg.evaluate("document.activeElement?.dataset?.ring")
            check(v1 == (v0 + 1) % n and v2 == v0 and foc == k, f'Pfeiltasten {k}: {v0} -> {v1} -> {v2}, Fokus {foc}, valuetext {await attr(g, "aria-valuetext")!r}')
        # kind: links von "a thing" ist "read · sealed": springt zurück
        g = '#tdisc .tring[data-ring="kind"]'; r0 = await rot('kind')
        await pg.focus(g); await clr(); await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(100)
        mid_t = await rot('kind'); await pg.wait_for_timeout(700)
        check(mid_t != r0 and await rot('kind') == r0 and await attr(g, 'aria-valuenow') == '0', f'read · sealed per Taste springt zurück ({r0} -> {mid_t} -> {await rot("kind")})')
        # 4. Mitte
        await clr(); await pg.evaluate(f"document.querySelector('{D} [data-tsp]').dispatchEvent(new MouseEvent('click', {{bubbles:true}}))"); await pg.wait_for_timeout(100)
        check(await attr(f'{D} [data-tsp]', 'aria-checked') == 'false' and [x for x in await ev() if x[0] != 'anim'] == [['center', {}]], f'Mitte antippen: not spared ({await ev()})')
        check((await pg.evaluate(f"document.querySelector('{D} .tselft').textContent")).strip().lower() == 'not spared', 'Mitte: Text not spared')
        await pg.focus(f'{D} [data-tsp]'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(100)
        check(await attr(f'{D} [data-tsp]', 'aria-checked') == 'true' and await pg.evaluate("document.activeElement?.hasAttribute('data-tsp')"), 'Mitte Enter: spared, Fokus bleibt')
        await pg.keyboard.press(' '); await pg.wait_for_timeout(100)
        check(await attr(f'{D} [data-tsp]', 'aria-checked') == 'false', 'Mitte Leertaste')
        await pg.keyboard.press(' '); await pg.wait_for_timeout(100)
        # 5. Radius (Frost Nova hat eine Fläche)
        await codex('Frost Nova')
        await clr(); await pg.evaluate(f"document.querySelector('{D} [data-trad=\"3\"]').dispatchEvent(new MouseEvent('click', {{bubbles:true}}))"); await pg.wait_for_timeout(100)
        check(await attr(f'{D} [data-trad="3"]', 'aria-checked') == 'true' and [x for x in await ev() if x[0] != 'anim'] == [['radius', {'v': 3}]], 'Radius 3 angetippt')
        await pg.focus(f'{D} [data-trad="1"]'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(100)
        check(await attr(f'{D} [data-trad="1"]', 'aria-checked') == 'true' and await pg.evaluate("document.activeElement?.dataset?.trad") == '1', 'Radius 1 per Enter, Fokus bleibt')
        await pg.evaluate(f"document.querySelector('{D} [data-trad=\"2\"]').dispatchEvent(new MouseEvent('click', {{bubbles:true}}))"); await pg.wait_for_timeout(100)
        # 6. Seite: Edelstein, Worte
        await clr(); await pg.evaluate(f"document.querySelector('{D} [data-tsidetoggle]').dispatchEvent(new MouseEvent('click', {{bubbles:true}}))"); await pg.wait_for_timeout(900)
        now = await pg.evaluate(f"document.querySelector('{D}').classList.contains('tnow')")
        check(now and await attr(f'{D} [data-tside="now"]', 'aria-checked') == 'true' and (await ev())[0] == ['side', {}], f'Edelstein: as it is ({await ev()})')
        check(['anim', {'change': 'side', 'done': True}] in await ev(), 'side endet mit anim done')
        await clr(); await pg.evaluate(f"document.querySelector('{D} [data-tside=\"then\"]').dispatchEvent(new MouseEvent('click', {{bubbles:true}}))"); await pg.wait_for_timeout(900)
        check(not await pg.evaluate(f"document.querySelector('{D}').classList.contains('tnow')") and (await ev())[0] == ['side', {'side': 'then'}], 'SHALL BE angetippt')
        await pg.focus(f'{D} [data-tside="now"]'); await pg.keyboard.press('Enter'); await pg.wait_for_timeout(900)
        check(await pg.evaluate(f"document.querySelector('{D}').classList.contains('tnow')"), 'AS IT IS per Enter')
        await pg.focus(f'{D} [data-tsidetoggle]'); await pg.keyboard.press(' '); await pg.wait_for_timeout(900)
        check(not await pg.evaluate(f"document.querySelector('{D}').classList.contains('tnow')"), 'Edelstein per Leertaste')
        # 7. Umrüsten a thing -> free force per Taste, busy, Fokus bleibt auf kind
        g = '#tdisc .tring[data-ring="kind"]'
        await pg.focus(g); await clr(); t0 = await pg.evaluate("performance.now()")
        await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(150)
        busy1 = await pg.evaluate(f"document.querySelector('{D}').classList.contains('tbusy')")
        dis = await attr('#tdisc .tring[data-ring="form"]', 'aria-disabled')
        await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(50)   # während busy: nichts
        await pg.wait_for_timeout(2000)
        e = await pg.evaluate("__ev.map(x => [x[0], x[1], x[2]])")
        done = [x for x in e if x[0] == 'anim' and x[1]['change'] == 'reconfigure']
        busy2 = await pg.evaluate(f"document.querySelector('{D}').classList.contains('tbusy')")
        rings = await pg.evaluate("[...document.querySelectorAll('#tdisc .tring')].map(g => g.dataset.ring).reverse()")
        foc = await pg.evaluate("document.activeElement?.dataset?.ring")
        if reduce:
            check(not busy1 and not busy2 and 'amt' in rings, f'reduziert: sofort umgerüstet, kein busy ({rings})')
        else:
            check(busy1 and dis == 'true', f'Umrüsten: busy und aria-disabled ({busy1}, {dis})')
            check(len(done) == 1 and done[0][2] - t0 <= 1800, f'Umrüsten: ein anim done nach {done[0][2] - t0 if done else None:.0f} ms')
            check(not busy2 and 'amt' in rings, f'Umrüsten: wieder frei, Ringe {rings}')
        check(await attr(g, 'aria-valuenow') == '1' and foc == 'kind', f'Umrüsten: kind auf free force, Fokus {foc}')
        check(await pg.evaluate("[...document.querySelectorAll('#tdisc .tring')].every(g => !g.style.opacity && !g.style.transition)"), 'Umrüsten: keine Reste an Übergängen')
        # zurück zu a thing per Ziehen
        await clr(); R = await ring('kind'); midk = (R['r0'] + R['r1']) / 2
        x, y = await pt(midk, 0); await pg.mouse.move(x, y); await pg.mouse.down()
        for a in range(4, 124, 6):
            x, y = await pt(midk, a); await pg.mouse.move(x, y); await pg.wait_for_timeout(15)
        await pg.mouse.up(); await pg.wait_for_timeout(2000)
        rings = await pg.evaluate("[...document.querySelectorAll('#tdisc .tring')].map(g => g.dataset.ring).reverse()")
        check('dens' in rings and not await pg.evaluate(f"document.querySelector('{D}').classList.contains('tbusy')"), f'Ziehen auf a thing: umgerüstet, frei ({rings})')
        # 8. Maß-Ring klappt aus (form here -> bolt) und ein
        await codex('Conjure Water')
        n0 = await pg.evaluate("document.querySelectorAll('#tdisc .tring').length")
        await pg.focus('#tdisc .tring[data-ring="form"]'); await clr(); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(80)
        mid_op = await pg.evaluate("document.querySelector('#tdisc .tring[data-ring=\"dist\"]')?.style.opacity")
        await pg.wait_for_timeout(700)
        n1 = await pg.evaluate("document.querySelectorAll('#tdisc .tring').length")
        has = await pg.evaluate("!!document.querySelector('#tdisc .tring[data-ring=\"dist\"]')")
        check(has and n1 >= n0 and (await shows()) == ['unfold'] and ['anim', {'change': 'unfold', 'done': True}] in await ev(), f'Maß-Ring dist klappt aus ({n0} -> {n1}, {await shows()}, Deckkraft unterwegs {mid_op!r})')
        check(await pg.evaluate("document.activeElement?.dataset?.ring") == 'form', 'Fokus bleibt nach unfold auf form')
        await clr(); await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(80)
        gone = await pg.evaluate("document.querySelectorAll('#tdisc .tring.tgone').length")
        await pg.wait_for_timeout(700)
        has = await pg.evaluate("!!document.querySelector('#tdisc .tring[data-ring=\"dist\"]')")
        gone2 = await pg.evaluate("document.querySelectorAll('#tdisc .tring.tgone').length")
        check(not has and gone2 == 0 and (reduce or gone >= 1), f'Maß-Ring dist klappt ein (verblassend: {gone}, danach {gone2})')
        # 9. Abbruch: zwei schnelle Tasten, jede Bewegung meldet genau ein done
        await clr(); await pg.focus('#tdisc .tring[data-ring="dur"]')
        await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(100); await pg.keyboard.press('ArrowLeft'); await pg.wait_for_timeout(900)
        sh = await shows(); dn = [d for t, d in await ev() if t == 'anim']
        check(len(sh) == len(dn) == 2, f'Abbruch: {sh} / {len(dn)} done')
        check(await pg.evaluate("document.querySelector('#tdisc .tring[data-ring=\"temp\"]').getAttribute('aria-label')") is not None, 'aria-label an Ringen')
        print('\n'.join(msgs) or 'keine Konsolenfehler'); bad += len(msgs)
        await b.close()
    print('Fehler:', bad)
    return bad

if __name__ == '__main__':
    a = sys.argv[1:]
    sys.exit(1 if asyncio.run(main(a[0], '--reduce' in a)) else 0)
