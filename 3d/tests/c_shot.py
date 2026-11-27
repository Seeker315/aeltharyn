"""Agent C: Screenshots der Gravur-Vorschau und Messwerte. python3 c_shot.py [case] [q] [mode] [pp]"""
import sys, json, asyncio
from playwright.async_api import async_playwright
BASE = 'http://localhost:8103/tests/engrave-test.html'
async def main():
    case = sys.argv[1] if len(sys.argv) > 1 else 'Blizzard'
    q = sys.argv[2] if len(sys.argv) > 2 else '4,4096'
    mode = sys.argv[3] if len(sys.argv) > 3 else 'color'
    pp = sys.argv[4] if len(sys.argv) > 4 else '2'
    out = sys.argv[5] if len(sys.argv) > 5 else None
    extra = sys.argv[6] if len(sys.argv) > 6 else ''
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 800, 'height': 820})
        logs = []
        pg.on('console', lambda m: logs.append(f'{m.type}: {m.text}'))
        pg.on('pageerror', lambda e: logs.append(f'pageerror: {e}'))
        from urllib.parse import quote
        await pg.goto(f'{BASE}?case={quote(case)}&q={q}&mode={mode}&pp={pp}{extra}')
        await pg.wait_for_function('window.__engrave && window.__engrave.done', timeout=120000)
        info = await pg.evaluate('window.__engrave.info')
        if out:
            import base64
            url = await pg.evaluate("document.querySelector('#pv').toDataURL()")
            open(out, 'wb').write(base64.b64decode(url.split(',')[1]))
        print(json.dumps(info, ensure_ascii=False))
        for l in logs: print(l)
        await b.close()
asyncio.run(main())
