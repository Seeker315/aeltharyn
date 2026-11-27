"""Neun Proben über den Codex des Tabletts. Aufruf: python3 probe.py <url> [--no-webgl] [--reduce]
Druckt je Werk den Wert aus .tforce span und meldet Abweichungen. Exit 1 bei Fehler."""
import asyncio, sys
from playwright.async_api import async_playwright

WANT = {'Frostbolt': '8', 'Fireball': '9', 'Frost Nova': '16', 'Blizzard': '96', 'Arcane Missiles': '25.5',
        'Conjure Water': '12', 'Water to ice': '4', 'Kindle a candle': '2', 'Sharpen a blade': '8'}

async def main(url, nowebgl=False, reduce=False):
    async with async_playwright() as p:
        args = ['--no-sandbox'] + (['--disable-webgl', '--disable-3d-apis'] if nowebgl else [])
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        ctx = await b.new_context(viewport={'width': 1300, 'height': 1000}, reduced_motion='reduce' if reduce else 'no-preference')
        pg = await ctx.new_page(); msgs = []
        pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and msgs.append('CON ' + m.text))
        await pg.goto(url); await pg.wait_for_timeout(1500)
        if not await pg.locator('#tcodex').is_visible():
            await pg.click('[data-tcodex]'); await pg.wait_for_timeout(400)
        bad = 0
        for name, want in WANT.items():
            await pg.click(f'#tcodex button:text-is("{name}")'); await pg.wait_for_timeout(2200)
            got = (await pg.inner_text('.tforce span')).strip()
            ok = got == want; bad += not ok
            print(('OK  ' if ok else 'FAIL'), name, got, '' if ok else f'(soll {want})')
        print('\n'.join(msgs) or 'keine Konsolenfehler')
        await b.close(); return bad + len([m for m in msgs if m.startswith('ERR')])

if __name__ == '__main__':
    a = sys.argv[1:]
    sys.exit(1 if asyncio.run(main(a[0], '--no-webgl' in a, '--reduce' in a)) else 0)
