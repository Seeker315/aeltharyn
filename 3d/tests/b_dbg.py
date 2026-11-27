"""B: lädt eine Seite und druckt alle Konsolenmeldungen. python3 3d/tests/b_dbg.py url [js] [ms]"""
import asyncio, sys
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 1366, 'height': 768})
        pg.on('pageerror', lambda e: print('PAGEERR', e))
        pg.on('console', lambda m: print('CON', m.type, m.text[:400]))
        await pg.goto(sys.argv[1]); await pg.wait_for_timeout(int(sys.argv[3]) if len(sys.argv) > 3 else 5000)
        if len(sys.argv) > 2 and sys.argv[2]: print('JS', await pg.evaluate(sys.argv[2]))
        await b.close()
asyncio.run(main())
