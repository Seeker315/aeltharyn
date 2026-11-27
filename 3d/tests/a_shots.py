"""Screenshots der Scheibe (#tdisc) für den Vergleich alt gegen neu (Agent A).
Aufruf: python3 a_shots.py <url> <ausgabeordner> [--reduce] [--size 1920x1080]
Fälle: start, frostbolt, frostbolt_now, nova_r4_notspared, missiles, blizzard.
Die Ley-Linie pulsiert; für das Bild wird das Pulsieren kurz angehalten."""
import asyncio, sys, pathlib
from playwright.async_api import async_playwright

FREEZE = "(() => { const s = document.createElement('style'); s.id = 'afreeze'; s.textContent = '.tley{animation:none !important}'; document.head.appendChild(s); })()"
UNFREEZE = "document.getElementById('afreeze')?.remove()"
JSCLICK = "sel => { const el = document.querySelector('#tdisc ' + sel); el.dispatchEvent(new MouseEvent('click', {bubbles:true})); }"

async def main(url, out, reduce=False, vw=1366, vh=768):
    out = pathlib.Path(out); out.mkdir(parents=True, exist_ok=True)
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        ctx = await b.new_context(viewport={'width': vw, 'height': vh}, reduced_motion='reduce' if reduce else 'no-preference')
        pg = await ctx.new_page(); msgs = []
        pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
        pg.on('console', lambda m: m.type in ('error', 'warning') and msgs.append(m.type + ' ' + m.text))
        await pg.goto(url); await pg.wait_for_timeout(1500)

        async def shot(name):
            await pg.mouse.move(2, 2)
            await pg.evaluate(FREEZE); await pg.wait_for_timeout(120)
            await pg.locator('#tdisc').screenshot(path=str(out / f'{name}.png'))
            await pg.evaluate(UNFREEZE)

        async def codex(name):
            if not await pg.locator('#tcodex').is_visible():
                await pg.click('[data-tcodex]'); await pg.wait_for_timeout(400)
            await pg.click(f'#tcodex button:text-is("{name}")'); await pg.wait_for_timeout(2600)

        await shot('start')
        await codex('Frostbolt'); await shot('frostbolt')
        await pg.evaluate(JSCLICK, '[data-tside="now"]'); await pg.wait_for_timeout(1600); await shot('frostbolt_now')
        await codex('Frost Nova')
        await pg.evaluate(JSCLICK, '[data-trad="4"]'); await pg.wait_for_timeout(900)
        await pg.evaluate(JSCLICK, '[data-tsp]'); await pg.wait_for_timeout(900); await shot('nova_r4_notspared')
        await codex('Arcane Missiles'); await shot('missiles')
        await codex('Blizzard'); await shot('blizzard')
        print('\n'.join(msgs) or 'keine Konsolenmeldungen')
        await b.close()

if __name__ == '__main__':
    a = sys.argv[1:]
    vw, vh = (int(x) for x in a[a.index('--size') + 1].split('x')) if '--size' in a else (1366, 768)
    asyncio.run(main(a[0], a[1], '--reduce' in a, vw, vh))
