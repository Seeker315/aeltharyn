#!/usr/bin/env python3
"""Screenshots der Lookdev-Szene (Agent D). Server: cd 3d && python3 -m http.server 8104
Aufruf: python3 3d/tests/d_shoot.py OUTDIR "v=a&cam=top" [weitere Abfragen ...]
Schreibt je Abfrage ein PNG, gibt Konsolenmeldungen und Messwerte aus; Exitcode 1 bei Konsolenfehlern."""
import sys, json, re
from playwright.sync_api import sync_playwright
import os
PORT = os.environ.get('PORT', '8104')
out = sys.argv[1]; qs = sys.argv[2:]
bad = 0
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'])
    for q in qs:
        pg = b.new_page(viewport={'width': 1920, 'height': 1080})
        msgs = []
        pg.on('console', lambda m: msgs.append((m.type, m.text)))
        pg.on('pageerror', lambda e: msgs.append(('pageerror', str(e))))
        pg.goto(f'http://localhost:{PORT}/lookdev/index.html?shot=1&{q}')
        try:
            pg.wait_for_function('window.__lookdev && window.__lookdev.ready', timeout=120000)
        except Exception as e:
            msgs.append(('timeout', str(e)[:200]))
        pg.wait_for_timeout(500)
        name = re.sub(r'[^a-z0-9]+', '_', q.lower()).strip('_') + '.png'
        pg.screenshot(path=f'{out}/{name}')
        info = pg.evaluate('window.__lookdev || null')
        errs = [m for m in msgs if m[0] in ('error', 'pageerror', 'timeout')]
        bad += len(errs)
        print(name, json.dumps(info), msgs if msgs else '')
        pg.close()
    b.close()
sys.exit(1 if bad else 0)
