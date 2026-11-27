"""Setzt 3d/index.html zusammen (Orchestrator, siehe CONTRACT.md Abschnitt 4).
index.html = part_head.html + script.js (drei Datenzeilen eingesetzt) + part_tail.html,
dazu vor dem Inline-Block: window.LeyRenderers und src/svg-renderer.js,
vor </body>: Importmap und src/loader.js.
Aufruf aus beliebigem Ordner: python3 3d/build.py"""
import pathlib, re

D = pathlib.Path(__file__).resolve().parent
S = D / 'src'
VERSION = '1'   # Cache-Anhängsel für GitHub Pages; bei jeder Veröffentlichung erhöhen

def main():
    head = (S / 'part_head.html').read_text(encoding='utf-8')
    script = (S / 'script.js').read_text(encoding='utf-8')
    tail = (S / 'part_tail.html').read_text(encoding='utf-8')
    for ph, f in (('/*__GLYPHS__*/', 'glyphs_line.txt'), ('/*__LINE__*/', 'line_line.txt'), ('/*__NEWG__*/', 'newg_line.txt')):
        assert ph in script, f'Platzhalter fehlt: {ph}'
        script = script.replace(ph, (S / f).read_text(encoding='utf-8'))
    # der Inline-Block beginnt mit dem letzten <script> in part_head
    i = head.rstrip().rfind('<script>')
    assert i >= 0, 'kein <script> am Ende von part_head.html'
    pre = ('<script>window.LeyRenderers = window.LeyRenderers || {};</script>\n'
           f'<script src="src/svg-renderer.js?v={VERSION}"></script>\n')
    head = head[:i] + pre + head[i:]
    post = ('<script type="importmap">{"imports": {'
            '"three": "./vendor/three/build/three.module.js", '
            '"three/addons/": "./vendor/three/examples/jsm/"}}</script>\n'
            f'<script type="module" src="src/loader.js?v={VERSION}"></script>\n')
    j = tail.rfind('</body>')
    assert j >= 0, 'kein </body> in part_tail.html'
    tail = tail[:j] + post + tail[j:]
    out = head + script + tail
    (D / 'index.html').write_text(out, encoding='utf-8')
    print('3d/index.html', len(out), 'Zeichen')

if __name__ == '__main__':
    main()
