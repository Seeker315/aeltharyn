"""Vertragsprobe der Steuerung (Agent A): ein Spion-Renderer nimmt die Ansichten entgegen.
Prüft tView gegen 3d/src/fixtures.json, genau ein show je Ereignis mit dem richtigen change, busy bei reconfigure
samt Freigabe nach anim done und nach 2,5 s ohne done, leyUseRenderer (Tausch, Fehlschlag, Fokus).
Aufruf: python3 a_contract.py http://localhost:8101/index.html?r=svg"""
import asyncio, sys, json, pathlib
from playwright.async_api import async_playwright

FIX = {c['_case']: c for c in json.loads((pathlib.Path(__file__).resolve().parent.parent / 'src' / 'fixtures.json').read_text())}

SPY = """async (mode) => {
  window.__log = [];
  LeyRenderers.spy = (el, {onEvent}) => { window.__emit = onEvent; const d = document.createElement('div');
    d.innerHTML = '<div data-ring="dens" tabindex="0">spy</div>'; el.appendChild(d);
    return {ready: Promise.resolve(), show(v, c){ __log.push({c, v: JSON.parse(JSON.stringify(v))});
      if (c !== 'init' && c !== 'state' && !(window.__nodone && c === 'reconfigure')) setTimeout(() => onEvent('anim', {change: c, done: true}), 60); },
      destroy(){ el.innerHTML = ''; }}; };
  await leyUseRenderer('spy');
  return document.querySelector('#tdisc').dataset.renderer;
}"""

def diff(a, b, path=''):
    out = []
    if isinstance(a, dict) and isinstance(b, dict):
        for k in set(a) | set(b):
            if k.startswith('_'): continue
            if k not in a or k not in b: out.append(f'{path}.{k} fehlt'); continue
            out += diff(a[k], b[k], f'{path}.{k}')
    elif isinstance(a, list) and isinstance(b, list):
        if len(a) != len(b): out.append(f'{path} Länge {len(a)} != {len(b)}')
        else:
            for i, (x, y) in enumerate(zip(a, b)): out += diff(x, y, f'{path}[{i}]')
    elif isinstance(a, (int, float)) and isinstance(b, (int, float)) and not isinstance(a, bool) and not isinstance(b, bool):
        if abs(a - b) > 1e-3: out.append(f'{path}: {a} != {b}')
    elif a != b: out.append(f'{path}: {a!r} != {b!r}')
    return out

async def main(url):
    bad = 0
    def check(ok, msg):
        nonlocal bad; bad += not ok; print(('OK  ' if ok else 'FAIL'), msg)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': 1366, 'height': 768})
        pg = await ctx.new_page(); msgs = []
        pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and 'favicon' not in m.text and 'Failed to load resource' not in m.text and msgs.append('CON ' + m.text))
        await pg.goto(url)
        await pg.wait_for_selector('#tdisc[data-renderer="svg"]', timeout=10000)
        # Fokus auf einem Ring, dann Tausch: Fokus muss auf denselben Ring
        await pg.focus('#tdisc .tring[data-ring="dens"]')
        r = await pg.evaluate(SPY)
        check(r == 'spy', f'leyUseRenderer(spy) setzt data-renderer ({r})')
        check(await pg.evaluate("document.querySelectorAll('#tdisc .tlayer').length") == 1, 'alte Ebene entfernt, eine Ebene')
        check(await pg.evaluate("document.activeElement?.dataset?.ring") == 'dens', 'Fokus bleibt auf Ring dens')
        init = await pg.evaluate("__log.map(x => x.c)")
        check(init == ['init'], f'Tausch zeigt genau ein init ({init})')
        if not await pg.locator('#tcodex').is_visible():
            await pg.click('[data-tcodex]'); await pg.wait_for_timeout(200)

        async def last(): return await pg.evaluate("__log[__log.length - 1].v")
        async def changes(): return await pg.evaluate("__log.map(x => x.c)")
        async def clear(): await pg.evaluate("__log.length = 0")
        async def emit(t, d): await pg.evaluate("([t, d]) => __emit(t, d)", [t, d])
        async def codex(name, wait=300):
            await clear(); await pg.click(f'#tcodex button:text-is("{name}")'); await pg.wait_for_timeout(wait)
        def cmp(case, v):
            d = diff(FIX[case], v); check(not d, f'Ansicht "{case}"' + ('' if not d else ': ' + '; '.join(d[:6])))

        await codex('Frostbolt'); cmp('Frostbolt', await last())
        await clear(); await emit('side', {'side': 'now'}); await pg.wait_for_timeout(100)
        c = await changes(); check(c == ['side'], f'side-Ereignis: genau ein show side ({c})')
        cmp('Frostbolt, side now', await last())
        await clear(); await emit('side', {'side': 'now'}); await pg.wait_for_timeout(100)
        c = await changes(); check(c == ['state'], f'side auf dieselbe Seite: ein show state ({c})')
        await clear(); await emit('side', {}); await pg.wait_for_timeout(100)
        c = await changes(); v = await last(); check(c == ['side'] and v['side'] == 'then', f'Edelstein schaltet um ({c}, {v["side"]})')
        for name in ['Fireball', 'Frost Nova', 'Conjure Water', 'Water to ice', 'Kindle a candle', 'Sharpen a blade', 'Blizzard']:
            await codex(name); c = await changes(); check(c == ['init'], f'Codex {name} ohne Artwechsel: init ({c})'); cmp(name, await last())
        # leere Formel: Kraft und Name tragen den letzten Stand weiter
        await codex('Sharpen a blade')
        await clear(); await emit('ring', {'key': 'dens', 'k': 2, 'via': 'tap'}); await emit('center', {}); await pg.wait_for_timeout(100)
        cmp('leer (then = now)', await last())
        await codex('Frost Nova')
        await clear(); await emit('radius', {'v': 4}); await pg.wait_for_timeout(100)
        c = await changes(); check(c == ['select'], f'radius: select ({c})'); cmp('Frost Nova, radius 4', await last())
        await clear(); await emit('center', {}); await pg.wait_for_timeout(100)
        c = await changes(); check(c == ['select'], f'center: select ({c})'); cmp('Frost Nova, radius 4, not spared', await last())
        await emit('radius', {'v': 2}); await emit('center', {}); await pg.wait_for_timeout(50)
        # Artwechsel: reconfigure mit busy; während busy kein Zustandswechsel; nach anim done ein state ohne busy
        await pg.evaluate("window.__nodone = true")
        await codex('Arcane Missiles', 50)
        c = await changes(); v0 = await pg.evaluate("__log[0].v.busy")
        check(c == ['reconfigure'] and v0 is True, f'Codex mit Artwechsel: reconfigure, busy ({c}, {v0})')
        await clear(); await emit('ring', {'key': 'form', 'k': 0, 'via': 'tap'}); await emit('center', {}); await pg.wait_for_timeout(20)
        c = await changes(); v = await last(); check(c == ['state', 'state'] and v['center']['spare'] is True and v['busy'] is True, f'Ereignisse während busy: nur state, keine Änderung ({c})')
        await clear(); await emit('anim', {'change': 'reconfigure', 'done': True}); await pg.wait_for_timeout(20)
        c = await changes(); v = await last(); check(c == ['state'] and v['busy'] is False, f'anim done gibt busy frei ({c})')
        cmp('Arcane Missiles', v)
        # ohne done: Zeitgrenze 2,5 s
        await codex('Frostbolt', 30); check((await last())['busy'] is True, 'reconfigure ohne done: busy')
        await pg.wait_for_timeout(2000); check((await last())['busy'] is True, 'nach 2,0 s noch busy')
        await pg.wait_for_timeout(700); v = await last(); check(v['busy'] is False, 'nach 2,5 s von selbst frei')
        await pg.evaluate("window.__nodone = false")
        # Ring-Ereignisse
        await clear(); await emit('ring', {'key': 'dens', 'k': 3, 'via': 'key'}); await pg.wait_for_timeout(50)
        c = await changes(); v = await last(); r = [x for x in v['rings'] if x['key'] == 'dens'][0]
        check(len(c) == 1 and c[0] in ('select', 'unfold') and r['sel'] == 3, f'ring dens k 3: ein show, sel 3 ({c}, {r["sel"]})')
        await clear(); await emit('ring', {'key': 'kind', 'k': 2, 'via': 'key'}); await pg.wait_for_timeout(100)
        c = await changes(); check(c == [], f'read · sealed: show erst nach 200 ms ({c})')
        await pg.wait_for_timeout(200); c = await changes(); v = await last()
        check(c == ['select'] and v['rings'][0]['sel'] == 0, f'read · sealed springt zurück ({c}, sel {v["rings"][0]["sel"]})')
        await codex('Frost Nova')
        await clear(); await emit('ring', {'key': 'form', 'k': 1, 'via': 'drag'}); await pg.wait_for_timeout(100)
        c = await changes(); v = await last(); check(c == ['unfold'] and 'dist' in [x['key'] for x in v['rings']], f'form bolt: Maß-Ring klappt aus, unfold ({c})')
        await clear(); await emit('ring', {'key': 'form', 'k': 2, 'via': 'tap'}); await pg.wait_for_timeout(100)
        c = await changes(); v = await last(); check(c == ['unfold'] and 'dist' not in [x['key'] for x in v['rings']], f'form nova: Maß-Ring klappt ein, unfold ({c})')
        await clear(); await emit('ring', {'key': 'kind', 'k': 1, 'via': 'drag'}); await pg.wait_for_timeout(20)
        c = await changes(); check(c[:1] == ['reconfigure'], f'kind per Ziehen: reconfigure ({c})'); await pg.wait_for_timeout(300)
        await clear(); await emit('ring', {'key': 'temp', 'k': 0, 'via': 'key'}); await pg.wait_for_timeout(50)
        c = await changes(); check(c == ['state'], f'gesperrter Ring: nur state ({c})')
        await emit('ring', {'key': 'kind', 'k': 0, 'via': 'tap'}); await pg.wait_for_timeout(300)
        # Fehlschlag beim Tausch: alte Ebene bleibt
        r = await pg.evaluate("""async () => { LeyRenderers.bad = () => ({ready: Promise.reject(new Error('kaputt')), show(){}, destroy(){}});
          try { await leyUseRenderer('bad'); return 'kein Fehler'; } catch(e) { return e.message + '|' + document.querySelector('#tdisc').dataset.renderer + '|' + document.querySelectorAll('#tdisc .tlayer').length; } }""")
        check(r == 'kaputt|spy|1', f'ready scheitert: abgelehnt, alte Ebene bleibt ({r})')
        r = await pg.evaluate("async () => { await leyUseRenderer('svg'); return document.querySelector('#tdisc').dataset.renderer + '|' + document.querySelectorAll('#tdisc .tlayer').length + '|' + !!document.querySelector('#tdisc .tlayer svg'); }")
        check(r == 'svg|1|true', f'zurück zu svg ({r})')
        print('\n'.join(msgs) or 'keine Konsolenfehler'); bad += len(msgs)
        await b.close()
    print('Fehler:', bad)
    return bad

if __name__ == '__main__':
    sys.exit(1 if asyncio.run(main(sys.argv[1])) else 0)
