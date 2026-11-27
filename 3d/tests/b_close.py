"""B: Nahaufnahmen (Ringkanten, Pilaster) mit eigener Kamera. python3 3d/tests/b_close.py url ausgabeordner"""
import asyncio, sys, base64
from playwright.async_api import async_playwright
URL, OUT = sys.argv[1], sys.argv[2]
SHOTS = {  # Kamera-Position, Ziel (cm)
  'nah_ringkanten': ([4.0, 3.2, 1.5], [6.5, 0.0, -6.5]),
  'nah_ringkanten_flach': ([0.0, 1.2, 4.0], [0.0, 0.0, -9.0]),
  'nah_pilaster': ([6.0, 6.0, -10.0], [0.0, 0.8, -19.3]),
}
async def main():
    async with async_playwright() as p:
        b = await p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--ignore-gpu-blocklist'])
        pg = await b.new_page(viewport={'width': 1366, 'height': 900})
        await pg.goto(URL); await pg.wait_for_function('window.T && T.ok', timeout=60000); await pg.wait_for_timeout(2500)
        for name, (pos, tgt) in SHOTS.items():
            url = await pg.evaluate("""([pos, tgt]) => { const D = T.R._debug, THREE = D.THREE, c = new THREE.PerspectiveCamera(35, 1, 0.1, 200);
              c.position.set(...pos); c.lookAt(...tgt); D.renderer.render(D.scene, c); return D.renderer.domElement.toDataURL('image/png'); }""", [pos, tgt])
            open(f'{OUT}/{name}.png', 'wb').write(base64.b64decode(url.split(',')[1]))
        await b.close()
asyncio.run(main())
