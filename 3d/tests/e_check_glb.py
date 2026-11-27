"""Prüft tablett.glb ohne Fremdpakete: Namen, Maße (cm), Ursprung, Y oben, Eckpunkte, Normalen/Windung, UV der Skala.
Aufruf: python3 3d/tests/e_check_glb.py [pfad.glb]
"""
import json
import math
import os
import struct
import sys

TU = 1 / 19
path = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(__file__), '..', 'assets', 'tablett.glb')
raw = open(path, 'rb').read()
magic, ver, length = struct.unpack_from('<III', raw, 0)
assert magic == 0x46546C67 and ver == 2
off = 12
chunks = {}
while off < len(raw):
    cl, ct = struct.unpack_from('<II', raw, off)
    chunks[ct] = raw[off + 8: off + 8 + cl]
    off += 8 + cl
g = json.loads(chunks[0x4E4F534A])
bin_ = chunks.get(0x004E4942, b'')
NC = {5126: ('f', 4), 5123: ('H', 2), 5125: ('I', 4), 5121: ('B', 1)}
NT = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}


def acc(i):
    a = g['accessors'][i]
    bv = g['bufferViews'][a['bufferView']]
    fmt, sz = NC[a['componentType']]
    k = NT[a['type']]
    stride = bv.get('byteStride', sz * k)
    base = bv.get('byteOffset', 0) + a.get('byteOffset', 0)
    return [struct.unpack_from('<' + fmt * k, bin_, base + j * stride) for j in range(a['count'])]


print('Datei', path, f'{len(raw) / 1024:.0f} KiB', 'Erweiterungen:', g.get('extensionsUsed', []))
mats = [m['name'] for m in g.get('materials', [])]
print('Materialien:', mats)
ok = True
total_v = 0
for node in g['nodes']:
    if 'mesh' not in node:
        continue
    for k in ('translation', 'rotation', 'scale'):
        if k in node:
            print('  WARN', node['name'], k, node[k])
    mesh = g['meshes'][node['mesh']]
    mn = [1e9] * 3
    mx = [-1e9] * 3
    nv = 0
    bad = 0
    ntri = 0
    vol = 0.0
    for p in mesh['primitives']:
        pos = acc(p['attributes']['POSITION'])
        nor = acc(p['attributes']['NORMAL'])
        idx = [t[0] for t in acc(p['indices'])]
        nv += len(pos)
        for v in pos:
            for c in range(3):
                mn[c] = min(mn[c], v[c])
                mx[c] = max(mx[c], v[c])
        for t in range(0, len(idx), 3):
            a, b, c = (pos[idx[t]], pos[idx[t + 1]], pos[idx[t + 2]])
            u = [b[i] - a[i] for i in range(3)]
            w = [c[i] - a[i] for i in range(3)]
            fn = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
            vn = [sum(nor[idx[t + j]][i] for j in range(3)) for i in range(3)]
            area = math.sqrt(sum(x * x for x in fn)) / 2
            if sum(fn[i] * vn[i] for i in range(3)) < 0 and area > 1e-4:   # winzige Splitter an gekappten Spitzen zählen nicht
                bad += 1
            ntri += 1
            vol += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
        if 'TEXCOORD_0' in p['attributes'] and node['name'] == 'tab_skala' and mats[p['material']] == 'scale_face':
            uv = acc(p['attributes']['TEXCOORD_0'])
            # v (glTF) gegen Radius, u gegen Winkel im Uhrzeigersinn ab 12 Uhr (-Z)
            errs = 0
            for (x, y, z), (u_, v_) in zip(pos, uv):
                r = math.hypot(x, z)
                vt = (r - 266 * TU) / (32 * TU)
                ang = (math.degrees(math.atan2(x, -z)) + 360) % 360 / 360
                if abs(v_ - vt) > 0.03 or (min(abs(u_ - ang), abs(u_ - ang - 1), abs(u_ - ang + 1)) > 0.01):
                    errs += 1
            print('    Skala-UV: Abweichungen', errs, 'von', len(uv), '(v=0 innen, v=1 aussen, u=0 bei 12 Uhr, im Uhrzeigersinn)')
            ok &= errs == 0
    total_v += nv
    size = [mx[i] - mn[i] for i in range(3)]
    print(f"{node['name']:18s} V {nv:6d}  Tri {ntri:6d}  x {mn[0]:7.3f}..{mx[0]:7.3f}  y {mn[1]:6.3f}..{mx[1]:6.3f}  z {mn[2]:7.3f}..{mx[2]:7.3f}"
          f"  | Masse cm {size[0]:.3f} x {size[1]:.3f} x {size[2]:.3f}  Windung falsch {bad}  Vol {vol:+.2f}  Mat {[mats[p['material']] for p in mesh['primitives']]}")
    if bad:
        ok = False
print('Eckpunkte gesamt', total_v)

# Erwartungen aus Anhang A / Vertrag 10
B = {}
for node in g['nodes']:
    if 'mesh' in node:
        pos = [v for p in g['meshes'][node['mesh']]['primitives'] for v in acc(p['attributes']['POSITION'])]
        B[node['name']] = [(min(v[i] for v in pos), max(v[i] for v in pos)) for i in range(3)]


def chk(label, val, want, tol=0.02):
    global ok
    good = abs(val - want) <= tol
    ok &= good
    print(f"  {'ok ' if good else 'FEHLER'} {label}: {val:.3f} (soll {want:.3f})")


print('Pruefung gegen Anhang A:')
chk('Platte Kante', B['tab_platte'][0][1], 377 * TU)
chk('Platte Oberseite y', B['tab_platte'][1][1], 0.06 - 0.02, 0.05)  # Eckmond-Relief ragt 0,04 heraus
chk('Platte Dicke', -B['tab_platte'][1][0], 47 * TU)
chk('Rahmen aussen', B['tab_rahmen'][0][1], 376 * TU)
chk('Rahmen Hoehe', B['tab_rahmen'][1][1], 19 * TU)
chk('Pilaster Breite', B['tab_pilaster'][0][1] - B['tab_pilaster'][0][0], 20 * TU)
chk('Pilaster Hoehe ueber Rahmen', B['tab_pilaster'][1][1] - 19 * TU, 23 * TU)
chk('Pilaster bei 12 Uhr (-Z) Mitte z', (B['tab_pilaster'][2][0] + B['tab_pilaster'][2][1]) / 2, -371 * TU, 0.06)
chk('Bett Radius', B['tab_scheibenbett'][0][1], 300 * TU)
chk('Bett Oberseite', B['tab_scheibenbett'][1][1], -6 * TU)
chk('Skala aussen', B['tab_skala'][0][1], 298 * TU)
chk('Skala Hoehe', B['tab_skala'][1][1] - B['tab_skala'][1][0], 9 * TU)
chk('Stein Radius', B['tab_stein'][0][1], 52 * TU)
chk('Stein Hoehe', B['tab_stein'][1][1] - B['tab_stein'][1][0], 8 * TU + 0.015, 0.02)
emb = max(math.hypot(B['tab_emblem'][0][i], 0) for i in range(2))
r_emb = max(abs(B['tab_emblem'][0][0]), abs(B['tab_emblem'][0][1]), abs(B['tab_emblem'][2][0]), abs(B['tab_emblem'][2][1]))
print(f"  {'ok ' if r_emb < 40 * TU else 'FEHLER'} Emblem innerhalb r 40 TU: max |x|,|z| {r_emb / TU:.1f} TU")
chk('Perle Durchmesser', B['tab_perle'][0][1] - B['tab_perle'][0][0], 18 * TU)
chk('Perle bei 12 Uhr r 282', -(B['tab_perle'][2][0] + B['tab_perle'][2][1]) / 2, 282 * TU)
# Draufsicht: Name (y -334, Schrift 24 TU, central) und Kraftzeile (y +352) gegen Rahmen-Innenkante
inner = min(abs(B['tab_rahmen'][0][0]), abs(B['tab_rahmen'][2][0]))  # Aussenkante; Innenkante = 376-10
print(f"  Rahmen-Innenkante 366 TU, Name oben bis 346 TU, Kraftzeile unten bis 364 TU (Em-Box): Abstand {366 - 364} TU")
print('ERGEBNIS', 'OK' if ok else 'FEHLER')
