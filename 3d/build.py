"""Setzt 3d/index.html zusammen (Orchestrator, siehe CONTRACT.md Abschnitt 4).
index.html = part_head.html + script.js (drei Datenzeilen eingesetzt) + part_tail.html,
dazu vor dem Inline-Block: window.LeyRenderers und src/svg-renderer.js,
vor </body>: Importmap und src/loader.js.
Aufruf aus beliebigem Ordner: python3 3d/build.py"""
import pathlib, re

D = pathlib.Path(__file__).resolve().parent
S = D / 'src'
VERSION = '1'   # Cache-Anhängsel für GitHub Pages; bei jeder Veröffentlichung erhöhen

def glb_to_gltf_json():
    """tablett.glb -> tablett.gltf.json (glTF 2.0 als JSON, Puffer als data:-URI eingebettet).
    Grund: das claude.ai-Artifact liefert .glb nicht aus, .json schon. GLTFLoader liest beides."""
    import base64, json, struct
    src, dst = D / 'assets' / 'tablett.glb', D / 'assets' / 'tablett.gltf.json'
    b = src.read_bytes()
    magic, ver, length = struct.unpack_from('<4sII', b, 0)
    assert magic == b'glTF' and ver == 2, 'kein glTF 2.0'
    off, js, binc = 12, None, b''
    while off < length:
        clen, ctype = struct.unpack_from('<I4s', b, off); chunk = b[off + 8: off + 8 + clen]; off += 8 + clen
        if ctype == b'JSON': js = json.loads(chunk)
        elif ctype == b'BIN\x00': binc = chunk
    assert js is not None and len(js.get('buffers', [])) == 1
    js['buffers'][0]['uri'] = 'data:application/octet-stream;base64,' + base64.b64encode(binc).decode()
    dst.write_text(json.dumps(js, separators=(',', ':')), encoding='utf-8')
    print('3d/assets/tablett.gltf.json', dst.stat().st_size, 'Bytes')

def main():
    glb_to_gltf_json()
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
    # Zweite Fassung fürs claude.ai-Artifact: three.js vom CDN (jsdelivr ist dort erlaubt),
    # damit fremder Bibliothekscode nicht als eigene Datei veröffentlicht wird. Sonst identisch.
    cdn = 'https://cdn.jsdelivr.net/npm/three@0.187.0/'
    art = out.replace('"three": "./vendor/three/build/three.module.js"', f'"three": "{cdn}build/three.module.js"') \
             .replace('"three/addons/": "./vendor/three/examples/jsm/"', f'"three/addons/": "{cdn}examples/jsm/"')
    assert art != out, 'Importmap nicht gefunden'
    (D / 'index-artifact.html').write_text(art, encoding='utf-8')
    print('3d/index-artifact.html (three vom CDN)')

if __name__ == '__main__':
    main()
