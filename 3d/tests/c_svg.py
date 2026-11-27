"""Agent C: heutiges SVG (#tdisc) aus dem Wurzel-index.html fotografieren. python3 c_svg.py <Codex-Name|Start> <out.png>"""
import sys, asyncio
from playwright.async_api import async_playwright
async def main():
    name, out = sys.argv[1], sys.argv[2]
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome')
        pg = await b.new_page(viewport={'width': 1400, 'height': 1000}, device_scale_factor=2)
        await pg.goto('http://localhost:8104/index.html')
        await pg.evaluate('localStorage.clear()'); await pg.reload()
        await pg.wait_for_selector('#tdisc svg')
        if name != 'Start':
            await pg.click('[data-tcodex]')
            await pg.locator('[data-tpre]', has_text=name).first.click()
            await pg.wait_for_timeout(2500)
        await pg.evaluate("document.fonts.ready")
        await pg.wait_for_timeout(800)
        el = pg.locator('#tdisc svg')
        await el.scroll_into_view_if_needed()
        await el.screenshot(path=out)
        await b.close()
asyncio.run(main())
