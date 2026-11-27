"""B: Screenshots und Messungen der three-Testseite. Aufruf: python3 3d/tests/b_shots.py [url] [--swiftshader]"""
import asyncio, sys, json
from playwright.async_api import async_playwright
URL = next((a for a in sys.argv[1:] if a.startswith('http')), 'http://localhost:8122/tests/three-test.html')
import os
OUT = os.environ.get('BOUT', '/home/claude/out/b/')
async def main():
    async with async_playwright() as p:
        args = ['--no-sandbox', '--enable-webgl', '--ignore-gpu-blocklist']
        if '--swiftshader' in sys.argv: args += ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=args)
        for W, H in [(1366, 768), (1920, 1080)]:
            ctx = await b.new_context(viewport={'width': W, 'height': H}, device_scale_factor=1)
            pg = await ctx.new_page(); msgs = []
            pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
            pg.on('console', lambda m: msgs.append(m.type + ' ' + m.text) if m.type in ('error', 'warning') else None)
            await pg.goto(URL); await pg.wait_for_function('window.T && window.T.ok', timeout=30000); await pg.evaluate('T.R._debug.freezePulse()'); await pg.wait_for_timeout(400)
            async def snap(name, js=None, wait=1200):
                if js: await pg.evaluate(js); await pg.wait_for_timeout(wait)
                await pg.locator('#tdisc').screenshot(path=f'{OUT}{W}x{H}_{name}.png')
            await snap('start')
            await snap('blizzard', "T.show(T.byCase('Blizzard'),'unfold')")
            await snap('arcane_missiles', "T.reconf('Arcane Missiles')", 2200)
            await snap('frostnova_r4_notspared', "T.reconf('Frost Nova, radius 4, not spared')", 2200)
            await snap('side_now', "T.show(T.byCase('Frostbolt, side now'),'init')")
            await pg.screenshot(path=f'{OUT}{W}x{H}_page.png')
            print(W, H, '\n'.join(msgs) or 'keine Konsolenmeldungen')
            await ctx.close()
        await b.close()
asyncio.run(main())
