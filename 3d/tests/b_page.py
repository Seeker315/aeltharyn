"""B: three-Renderer in der ganzen Seite (mit Steuerung A): Bild, Ziehen, Tastatur, Konsole.
python3 3d/tests/b_page.py <url von index.html?r=three> <ausgabeordner>"""
import asyncio, sys
from playwright.async_api import async_playwright
URL, OUT = sys.argv[1], sys.argv[2]
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--ignore-gpu-blocklist'])
        for W, H in [(1366, 768), (1920, 1080)]:
            pg = await b.new_page(viewport={'width': W, 'height': H}); msgs = []
            pg.on('pageerror', lambda e: msgs.append('ERR ' + str(e)))
            pg.on('console', lambda m: msgs.append(m.type + ' ' + m.text) if m.type in ('error', 'warning') and 'ReadPixels' not in m.text else None)
            await pg.goto(URL); await pg.wait_for_selector('#tdisc[data-renderer="three"]', timeout=15000); await pg.wait_for_timeout(1500)
            await pg.locator('#tdisc').scroll_into_view_if_needed()
            await pg.locator('#tdisc').screenshot(path=f'{OUT}/{W}x{H}_seite_disc.png')
            await pg.screenshot(path=f'{OUT}/{W}x{H}_seite.png')
            if W == 1366:
                box = await pg.locator('#tdisc canvas').bounding_box()
                cx, cy, s = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2, box['width'] / 760
                # Ring temp (r ≈ 140 TU) von 3 Uhr ein Stück im Uhrzeigersinn ziehen
                import math
                await pg.mouse.move(cx + 140 * s, cy); await pg.mouse.down()
                for i in range(1, 25):
                    a = math.radians(90 + 80 * i / 24); await pg.mouse.move(cx + 140 * s * math.sin(a), cy - 140 * s * math.cos(a)); await pg.wait_for_timeout(15)
                await pg.mouse.up(); await pg.wait_for_timeout(1200)
                f1 = await pg.inner_text('.tforce span')
                await pg.focus('#tdisc [data-ring="form"]'); await pg.keyboard.press('ArrowRight'); await pg.wait_for_timeout(1500)
                foc = await pg.evaluate("document.activeElement && document.activeElement.dataset.ring")
                await pg.mouse.click(cx, cy); await pg.wait_for_timeout(800)
                spare = await pg.evaluate("document.querySelector('#tdisc [data-tsp]').getAttribute('aria-checked')")
                await pg.locator('#tdisc').screenshot(path=f'{OUT}/{W}x{H}_seite_nach_bedienung.png')
                print('Kraft nach Ziehen', f1, '| Fokus nach Pfeil+Umrüsten', foc, '| spare', spare)
            print(W, H, '\n'.join(msgs) or 'keine Konsolenfehler')
            await pg.close()
        await b.close()
asyncio.run(main())
