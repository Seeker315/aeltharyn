"""Leywielder-Tablett: feste Teile aus Blender (Agent E, Vertrag v2 Abschnitt 2, 10, Anhang A).

Aufruf (bpy 4.2 als Python-Modul):
    /root/b42/bin/python 3d/blender/build_tablet.py
Umgebungsvariablen:
    TAB_PILASTER = c | b | a  Pilasterstil (c, Seekers Wahl: kanneliert mit Mondsichel-Kapitell; b: glatt, Mondsichel; a: kanneliert, schlichtes Kapitell)
    TAB_GLB      = Pfad       Ausgabe GLB  (Vorgabe 3d/assets/tablett.glb)
    TAB_BLEND    = Pfad       Ausgabe .blend (Vorgabe 3d/blender/tablett.blend, leer = keine)
    TAB_PROFILE  = 1          schreibt zusätzlich die Ringprofile nach 3d/assets/

Einheiten: 1 Blender-Einheit = 1 cm (glTF-Einheit = 1 cm nach Vertrag 10). 1 TU = 1/19 cm.
Achsen: in Blender Z oben, 12 Uhr = +Y. Der glTF-Exporter (+Y up) macht daraus three: Y oben, 12 Uhr = -Z.
SVG-Koordinaten (x rechts, y unten, relativ zum Mittelpunkt) -> Blender (x, -y).
"""
import bpy  # vor bmesh
import bmesh
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT3D = os.path.dirname(HERE)
ASSETS = os.path.join(ROOT3D, 'assets')

TU = 1.0 / 19.0
SEG = 288                      # Segmente großer Kreise
SHARP_DEG = 30.0

# ---------------------------------------------------------------- Höhen (cm)
PLATE_TOP = 0.0
PLATE_BOT = -47 * TU               # 2,474 cm
BED_FLOOR = -6 * TU                # Scheibenbett: Mulde r 300, Tiefe 6 TU
BED_R = 300 * TU
RECESS_BOT = BED_FLOOR - 0.03      # verdeckter Boden der Platte unter dem Bett
SKALA_R0, SKALA_R1 = 266 * TU, 298 * TU
SKALA_BOT = BED_FLOOR + 0.006
SKALA_TOP = SKALA_BOT + 9 * TU     # 0,474 cm hoch
STEIN_R = 52 * TU
STEIN_BOT = BED_FLOOR + 0.006
STEIN_TOP = STEIN_BOT + 8 * TU     # 0,421 cm hoch
RING_BOT = -0.30                   # Ringprofil (siehe ring_profile)
RING_TOP = 0.10
FRAME_OUT = 376                    # TU halbe Kantenlänge, Außenkante Rahmen = Plattenoberkante
FRAME_W = 10                       # TU (Vertrag: höchstens 20; 10 wegen Kraftzeile, siehe Bericht)
FRAME_H = 19 * TU
PIL_H = 23 * TU
PERLE_R = 9 * TU


def svg(x, y):
    """SVG-Punkt relativ zum Mittelpunkt (TU) -> Blender xy (cm)."""
    return (x * TU, -y * TU)


# ---------------------------------------------------------------- Materialien
def material(name, base, metallic=0.0, rough=0.4, spec=0.5, coat=0.0):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*base, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Specular IOR Level'].default_value = spec
    if coat:
        bsdf.inputs['Coat Weight'].default_value = coat
        bsdf.inputs['Coat Roughness'].default_value = 0.08
    m.diffuse_color = (*base, 1.0)
    return m


def materials():
    return {
        'marble': material('marble', (0.86, 0.85, 0.87), rough=0.32),
        'scale_face': material('scale_face', (0.86, 0.85, 0.87), rough=0.32),
        'moonsilver': material('moonsilver', (0.80, 0.81, 0.88), metallic=1.0, rough=0.22),
        'inlay': material('inlay', (0.035, 0.03, 0.055), rough=0.18),
        'gold': material('gold', (0.92, 0.70, 0.32), metallic=1.0, rough=0.25),
    }


# ---------------------------------------------------------------- Geometrie-Helfer
def rounded_rect(half, r, corner_seg=24, side_seg=1):
    """Gerundetes Quadrat, gegen den Uhrzeigersinn (von oben), Start rechts unten."""
    pts = []
    corners = [(half - r, -(half - r), -90), (half - r, half - r, 0), (-(half - r), half - r, 90), (-(half - r), -(half - r), 180)]
    for cx, cy, a0 in corners:
        for i in range(corner_seg + 1):
            a = math.radians(a0 + 90 * i / corner_seg)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
        # gerade Seite zum nächsten Eck: Zwischenpunkte optional
        if side_seg > 1:
            nx = pts[-1]
            # wird unten in finalize ergänzt
    return pts


def circle(r, n=SEG, a0=0.0):
    return [(r * math.cos(a0 + 2 * math.pi * i / n), r * math.sin(a0 + 2 * math.pi * i / n)) for i in range(n)]


def mark_sharp(bm, deg=SHARP_DEG):
    lim = math.radians(deg)
    for f in bm.faces:
        f.smooth = True
    for e in bm.edges:
        if len(e.link_faces) != 2:
            e.smooth = False
        else:
            try:
                e.smooth = e.calc_face_angle() <= lim
            except ValueError:
                e.smooth = False


def bm_to_object(bm, name, mats, recalc=True, sharp=True, coll=None, keep_uv=False):
    if not keep_uv:
        for lay in list(bm.loops.layers.uv.values()):
            bm.loops.layers.uv.remove(lay)
    if recalc:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    if sharp:
        mark_sharp(bm)
    else:
        for f in bm.faces:
            f.smooth = True
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    ob = bpy.data.objects.new(name, me)
    (coll or bpy.context.scene.collection).objects.link(ob)
    return ob


def loft(bm, loops, closed_profile=False, mat=0):
    """loops: Liste gleich langer, geschlossener Punktringe [(x,y,z)...]. Verbindet benachbarte Ringe mit Vierecken."""
    vs = [[bm.verts.new(p) for p in loop] for loop in loops]
    n = len(loops[0])
    pairs = list(zip(vs[:-1], vs[1:]))
    if closed_profile:
        pairs.append((vs[-1], vs[0]))
    for a, b in pairs:
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            f.material_index = mat
    return vs


def cap(bm, ring, mat=0):
    f = bm.faces.new(ring)
    f.material_index = mat
    return f


def lathe_loops(profile, n=SEG, a_from=0.0, a_to=None):
    """profile: [(r, z)] -> Ringe von Punkten. Bei a_to (Grad) offener Bogen statt Vollkreis."""
    loops = []
    if a_to is None:
        angs = [2 * math.pi * i / n for i in range(n)]
    else:
        angs = [math.radians(a_from + (a_to - a_from) * i / n) for i in range(n + 1)]
    for r, z in profile:
        loops.append([(r * math.sin(a), r * math.cos(a), z) for a in angs])
    return loops


def lathe_solid(name, profile, mats, mat_idx=None, n=SEG):
    """Geschlossenes Profil (r>0 überall) um die Achse gedreht."""
    bm = bmesh.new()
    loops = lathe_loops(profile, n)
    vs = [[bm.verts.new(p) for p in loop] for loop in loops]
    m = len(profile)
    for k in range(m):
        a, b = vs[k], vs[(k + 1) % m]
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            if mat_idx:
                f.material_index = mat_idx[k]
    return bm


def lathe_disc(profile, n=SEG, mat_idx=None):
    """Profil beginnt und endet auf der Achse (r=0): Deckel als n-Eck."""
    bm = bmesh.new()
    inner = profile[1:-1]
    loops = lathe_loops(inner, n)
    vs = [[bm.verts.new(p) for p in loop] for loop in loops]
    for k in range(len(inner) - 1):
        a, b = vs[k], vs[k + 1]
        for i in range(n):
            j = (i + 1) % n
            f = bm.faces.new((a[i], a[j], b[j], b[i]))
            if mat_idx:
                f.material_index = mat_idx[k + 1]
    f = bm.faces.new(vs[0])
    f2 = bm.faces.new(vs[-1])
    if mat_idx:
        f.material_index = mat_idx[0]
        f2.material_index = mat_idx[-1]
    return bm


# ---------------------------------------------------------------- 2D-Formen (Relief über Kurven)
def arc_pts(cx, cy, r, a0, a1, n):
    return [(cx + r * math.cos(a0 + (a1 - a0) * i / n), cy + r * math.sin(a0 + (a1 - a0) * i / n)) for i in range(n + 1)]


def bezier(p0, p1, p2, p3, n):
    out = []
    for i in range(n + 1):
        t = i / n
        u = 1 - t
        out.append((u**3 * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t**3 * p3[0],
                    u**3 * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t**3 * p3[1]))
    return out


def crescent_svg(w=32.0, n=40, trim_deg=5.0):
    """Mondsichel wie tmoon (T_CORNERS): M-16,-5 A18,18 0 0 0 16,-5 A14,14 0 0 1 -16,-5 Z, auf Breite w skaliert.
    SVG-Koordinaten (y unten), Schale nach unten. Obere Kante: Kreis r18 um (0,-13.25), untere: r16 um (0,-5).
    Spitzen um trim_deg gekappt (keine Nadelspitzen)."""
    s = w / 32.0
    c1 = -5 - math.sqrt(18**2 - 16**2)
    a_l = math.atan2(-5 - c1, -16)
    a_r = math.atan2(-5 - c1, 16)
    t = math.radians(trim_deg)
    upper = arc_pts(0, c1, 18, a_l - t * 0.6, a_r + t * 0.6, n)           # links -> rechts über unten
    xr = upper[-1][0]
    b0 = math.acos(min(1.0, xr / 16)) if abs(xr) < 16 else 0.0
    lower = arc_pts(0, -5, 16, b0, math.pi - b0, n)                    # rechts -> links über unten
    return [(x * s, y * s) for x, y in upper + lower]


def curve_relief(name, polys, z0, height, bevel, mats, coll=None):
    """polys: Liste geschlossener 2D-Polygone (Blender xy, cm). Relief von z0 bis z0+height, Kanten gerundet."""
    cu = bpy.data.curves.new(name + '_cu', 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'BOTH'
    cu.extrude = max(0.0, height / 2 - bevel)
    cu.bevel_depth = bevel
    cu.bevel_resolution = 2
    cu.offset = -bevel
    cu.resolution_u = 1
    for poly in polys:
        sp = cu.splines.new('POLY')
        sp.points.add(len(poly) - 1)
        for p, (x, y) in zip(sp.points, poly):
            p.co = (x, y, 0, 1)
        sp.use_cyclic_u = True
    ob = bpy.data.objects.new(name + '_tmp', cu)
    bpy.context.scene.collection.objects.link(ob)
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    bpy.data.objects.remove(ob)
    bpy.data.curves.remove(cu)
    bm = bmesh.new()
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=1e-6)
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 0, z0 + height / 2))
    return bm


# ---------------------------------------------------------------- Teile
def build_platte(M):
    bm = bmesh.new()
    top_out = rounded_rect(FRAME_OUT * TU, 29 * TU)
    edge_out = rounded_rect(377 * TU, 30 * TU)
    # Außenseite: oben (376) -> Fase -> 377 -> Wand -> Fase -> Boden
    L = lambda pts, z: [(x, y, z) for x, y in pts]
    vs = loft(bm, [L(top_out, 0.0), L(edge_out, -1 * TU), L(edge_out, PLATE_BOT + 1 * TU), L(top_out, PLATE_BOT)])
    cap(bm, vs[-1])
    # Oberseite mit Loch r 300
    hole = [bm.verts.new((x, y, 0.0)) for x, y in circle(BED_R)]
    edges = []
    ring = vs[0]
    for i in range(len(ring)):
        ev = (ring[i], ring[(i + 1) % len(ring)])
        edges.append(bm.edges.get(ev) or bm.edges.new(ev))
    for i in range(len(hole)):
        edges.append(bm.edges.new((hole[i], hole[(i + 1) % len(hole)])))
    bmesh.ops.triangle_fill(bm, use_beauty=True, use_dissolve=False, edges=edges, normal=(0, 0, 1))
    # Mulde: Wand und verdeckter Boden
    low = [bm.verts.new((x, y, RECESS_BOT)) for x, y in circle(BED_R)]
    n = len(hole)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((hole[i], hole[j], low[j], low[i]))
    cap(bm, low)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    # Eckmonde als flaches Relief (moonsilver), Lage (±294, ±276), Breite 32
    for sx in (-1, 1):
        for sy in (-1, 1):
            cx, cy = 294 * sx, 276 * sy
            poly = [svg(cx + x, cy + y) for x, y in crescent_svg(32)]
            dot = [svg(cx + 2.2 * math.cos(a), cy + 10 + 2.2 * math.sin(a)) for a in [2 * math.pi * i / 24 for i in range(24)]]
            rb = curve_relief('moon', [poly, dot], -0.02, 0.06, 0.015, M)
            bmesh.ops.recalc_face_normals(rb, faces=rb.faces[:])
            for f in rb.faces:
                f.material_index = 1
            me = bpy.data.meshes.new('tmp')
            rb.to_mesh(me)
            rb.free()
            bm.from_mesh(me)
            bpy.data.meshes.remove(me)
    return bm_to_object(bm, 'tab_platte', [M['marble'], M['moonsilver']], recalc=False)


def build_rahmen(M):
    """Umlaufender Rahmen 10 TU breit (376 -> 366), 19 TU hoch, Fasen oben, kleine Stufe innen."""
    bm = bmesh.new()
    # Profil (Einzug d in TU von der Außenkante 376, Höhe z in cm), gegen den Uhrzeigersinn im Querschnitt (außen links)
    # (Einzug d in TU von der Außenkante 376, Höhe in TU): außen Fase, oben flach, innen Fase, unten kleine Sockelstufe
    prof = [(0, 0), (FRAME_W, 0), (FRAME_W, 4), (FRAME_W - 1, 4.6), (FRAME_W - 1, 17.5), (FRAME_W - 2.5, 19), (1.5, 19), (0, 17.5)]
    prof = [(d, z * TU) for d, z in prof]
    loops = []
    for d, z in prof:
        half = FRAME_OUT - d
        r = 29 - d
        loops.append([(x, y, z) for x, y in rounded_rect(half * TU, r * TU)])
    loft(bm, loops, closed_profile=True)
    return bm_to_object(bm, 'tab_rahmen', [M['moonsilver']])


def box_bm(bm, x0, x1, y0, y1, z0, z1, ch=0.0, mat=0):
    """Quader mit Fase ch (cm) an den oberen Kanten."""
    pts = lambda c: [(x0 + c, y0 + c), (x1 - c, y0 + c), (x1 - c, y1 - c), (x0 + c, y1 - c)]
    if ch > 0:
        loops = [[(x, y, z0) for x, y in pts(0)], [(x, y, z1 - ch) for x, y in pts(0)], [(x, y, z1) for x, y in pts(ch)]]
    else:
        loops = [[(x, y, z0) for x, y in pts(0)], [(x, y, z1) for x, y in pts(0)]]
    vs = loft(bm, loops, mat=mat)
    cap(bm, vs[0], mat)
    cap(bm, vs[-1], mat)


def build_pilaster(M, style):
    """Pilaster bei 12 Uhr auf dem Rahmen. Objekt-Ursprung = Scheibenmittelpunkt: B setzt 4 Kopien mit rotation.y = k*pi/2."""
    bm = bmesh.new()
    yc = (FRAME_OUT - FRAME_W / 2) * TU          # Mitte des Rahmens (371 TU)
    dep = FRAME_W * TU                            # Tiefe = Rahmenbreite
    z = FRAME_H
    hw = 10 * TU                                  # 20 TU breit
    if style == 'a':
        # Basis 3 TU, Schaft 15 TU mit drei Kanneluren auf der Innenseite, Kapitell 5 TU (Hals + Abakus)
        zb, zs, zn = z + 3 * TU, z + 18 * TU, z + 19.2 * TU
        box_bm(bm, -hw, hw, yc - dep / 2, yc + dep / 2, z - 0.01, zb, ch=0.6 * TU)
        # Schaft-Querschnitt (Blender xy), Innenseite = -y; drei Kanneluren als Halbkreise r 1.9 TU
        sw = 8.2 * TU
        y_in, y_out = yc - dep / 2 + 0.9 * TU, yc + dep / 2 - 0.4 * TU
        sec = [(sw, y_out), (-sw, y_out), (-sw, y_in)]
        fr = 1.9 * TU
        for cx in (-4.9 * TU, 0.0, 4.9 * TU):
            for i in range(17):
                a = math.pi - math.pi * i / 16                  # Kehle schneidet in den Schaft (+y), Tiefe 0,7 r
                sec.append((cx + fr * math.cos(a), y_in + 0.7 * fr * math.sin(a)))
        sec.append((sw, y_in))
        vs = loft(bm, [[(x, y, zb - 0.01) for x, y in sec], [(x, y, zs) for x, y in sec]])
        # Deckel (nicht konvex: als n-Eck ok, glTF-Exporter trianguliert)
        cap(bm, vs[0])
        cap(bm, vs[-1])
        # Hals
        box_bm(bm, -9 * TU, 9 * TU, yc - dep / 2 + 0.6 * TU, yc + dep / 2 - 0.2 * TU, zs - 0.01, zn)
        # Abakus mit Fase
        box_bm(bm, -hw, hw, yc - dep / 2 - 0.6 * TU, yc + dep / 2, zn - 0.005, z + PIL_H, ch=0.8 * TU)
    elif style == 'c':
        # Seekers Wahl: Kanneluren wie A (drei, tiefer: Halbkreis r 2,2 TU) und Mondsichel-Kapitell wie B
        zb, zs, zn, za = z + 3 * TU, z + 17.3 * TU, z + 18.3 * TU, z + PIL_H - 1.2 * TU
        box_bm(bm, -hw, hw, yc - dep / 2, yc + dep / 2, z - 0.01, zb, ch=0.6 * TU)
        sw = 8.2 * TU
        y_in, y_out = yc - dep / 2 + 0.9 * TU, yc + dep / 2 - 0.4 * TU
        sec = [(sw, y_out), (-sw, y_out), (-sw, y_in)]
        fr = 2.2 * TU
        for cx in (-5.3 * TU, 0.0, 5.3 * TU):
            for i in range(17):
                a = math.pi - math.pi * i / 16                  # volle Halbkreis-Kehle (Tiefe 1,0 r)
                sec.append((cx + fr * math.cos(a), y_in + fr * math.sin(a)))
        sec.append((sw, y_in))
        vs = loft(bm, [[(x, y, zb - 0.01) for x, y in sec], [(x, y, zs) for x, y in sec]])
        cap(bm, vs[0])
        cap(bm, vs[-1])
        box_bm(bm, -9 * TU, 9 * TU, yc - dep / 2 + 0.6 * TU, yc + dep / 2 - 0.2 * TU, zs - 0.01, zn)
        box_bm(bm, -hw, hw, yc - dep / 2 - 0.4 * TU, yc + dep / 2, zn - 0.005, za, ch=0.5 * TU)
        cres = crescent_svg(15.0, n=32)
        ys = [y for _, y in cres]
        mid = (min(ys) + max(ys)) / 2
        poly = [(x * TU, yc + (mid - y) * TU) for x, y in cres]
        rb = curve_relief('pcres', [poly], za - 0.02, 1.2 * TU + 0.02, 0.012, M)
        me = bpy.data.meshes.new('tmp')
        rb.to_mesh(me)
        rb.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    else:
        # Flach: glatter Schaft, schmale Basis, Abakus mit Mondsichel-Relief (Schale zur Scheibenmitte)
        zb, za = z + 2 * TU, z + 19.5 * TU
        box_bm(bm, -hw, hw, yc - dep / 2, yc + dep / 2, z - 0.01, zb, ch=0.5 * TU)
        box_bm(bm, -8 * TU, 8 * TU, yc - dep / 2 + 1.4 * TU, yc + dep / 2 - 0.3 * TU, zb - 0.01, za)
        box_bm(bm, -hw, hw, yc - dep / 2 - 0.4 * TU, yc + dep / 2, za - 0.005, z + PIL_H - 1.2 * TU, ch=0.5 * TU)
        # Mondsichel auf dem Abakus, Spitzen nach außen (+y), Schale zur Mitte
        cres = crescent_svg(14.0, n=32)
        ys = [y for _, y in cres]
        mid = (min(ys) + max(ys)) / 2
        poly = [(x * TU, yc + (mid - y) * TU) for x, y in cres]
        # SVG-Schale zeigt nach unten (+y svg) -> in Blender -y = zur Mitte bei 12 Uhr
        rb = curve_relief('pcres', [poly], z + PIL_H - 1.2 * TU - 0.02, 1.2 * TU + 0.02, 0.012, M)
        me = bpy.data.meshes.new('tmp')
        rb.to_mesh(me)
        rb.free()
        bm.from_mesh(me)
        bpy.data.meshes.remove(me)
    return bm_to_object(bm, 'tab_pilaster', [M['moonsilver']])


def build_scheibenbett(M):
    # Boden der Mulde: Scheibe r 300, Oberseite bei -6 TU
    prof = [(0, BED_FLOOR - 0.05), (BED_R - 0.0005, BED_FLOOR - 0.05), (BED_R - 0.0005, BED_FLOOR), (0, BED_FLOOR)]
    bm = lathe_disc(prof)
    return bm_to_object(bm, 'tab_scheibenbett', [M['marble']])


def build_skala(M):
    """Annulus r 266..298, Höhe 9 TU, kleine Fasen. Oberseite eigenes Material scale_face mit UV:
    u = Winkel/360 im Uhrzeigersinn ab 12 Uhr, v (three/glTF) = 0 innen, 1 außen (wie Bs Lathe)."""
    c = 0.035
    r0, r1 = SKALA_R0, SKALA_R1
    prof = [(r0, SKALA_BOT), (r1, SKALA_BOT), (r1, SKALA_TOP - c), (r1 - c, SKALA_TOP), (r0 + c, SKALA_TOP), (r0, SKALA_TOP - c)]
    # eigene Lathe mit UV-Naht bei 12 Uhr (n+1 Spalten)
    n = SEG
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new('UVMap')
    angs = [2 * math.pi * i / n for i in range(n + 1)]
    vs = []
    for r, z in prof:
        row = []
        for i, a in enumerate(angs):
            if i == n:
                row.append(None)
            else:
                row.append(bm.verts.new((r * math.sin(a), r * math.cos(a), z)))
        row[-1] = row[0]
        vs.append(row)
    m = len(prof)
    top_k = 3  # Segment (r1-c,top) -> (r0+c,top) ist die Lauffläche
    for k in range(m):
        a, b = vs[k], vs[(k + 1) % m]
        ra, rb_ = prof[k][0], prof[(k + 1) % m][0]
        for i in range(n):
            f = bm.faces.new((a[i], b[i], b[i + 1], a[i + 1]))
            f.material_index = 1 if k == top_k else 0
            for lp in f.loops:
                vi = lp.vert
                # Spalte aus Lage des Loops bestimmen
                col = i if lp.vert in (a[i], b[i]) else i + 1
                if col == n:
                    pass
                rr = math.hypot(vi.co.x, vi.co.y)
                v_three = (rr - r0) / (r1 - r0)
                lp[uv].uv = (col / n, 1.0 - v_three)   # Blender-v = 1 - glTF-v
    for f in bm.faces:
        if f.material_index == 0:
            pass
    return bm_to_object(bm, 'tab_skala', [M['marble'], M['scale_face']], keep_uv=True)


def build_stein(M):
    c = 0.04
    prof = [(0, STEIN_BOT), (STEIN_R, STEIN_BOT), (STEIN_R, STEIN_TOP - c), (STEIN_R - c, STEIN_TOP), (0, STEIN_TOP)]
    bm = lathe_disc(prof, n=192)
    # innerer Silberring r 46 als flache Einlage, 0,015 cm erhaben
    rb = lathe_solid('r', [(45.4 * TU, STEIN_TOP - 0.01), (46.6 * TU, STEIN_TOP - 0.01), (46.6 * TU, STEIN_TOP + 0.015), (45.4 * TU, STEIN_TOP + 0.015)], None, n=192)
    for f in rb.faces:
        f.material_index = 1
    me = bpy.data.meshes.new('tmp')
    bmesh.ops.recalc_face_normals(rb, faces=rb.faces[:])
    rb.to_mesh(me)
    rb.free()
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    bm.from_mesh(me)
    bpy.data.meshes.remove(me)
    return bm_to_object(bm, 'tab_stein', [M['inlay'], M['moonsilver']], recalc=False)


def emblem_polys():
    """tSigil: translate(TC, TC-6) scale(.68); Sichel-Schale, offener Ring (Strich 3, runde Enden), Tropfen.
    Rechnung in SVG-Koordinaten (y unten, Winkel wachsend = im Uhrzeigersinn am Bildschirm) -> Blender xy (cm)."""
    T = lambda x, y: svg(0.68 * x, 0.68 * y - 6)
    D = math.radians
    polys = []
    # Schale: untere Kante Halbkreis r32 um (0,-2) (bis y 30), obere Kante Bogen r40 um (0,-26) (bis y 14); Spitzen gekappt
    n = 72
    lower = arc_pts(0, -2, 32, D(176), D(4), n)                       # links -> unten -> rechts
    xr = lower[-1][0]
    a0 = math.acos(xr / 40)
    upper = arc_pts(0, -26, 40, a0, math.pi - a0, n)                  # rechts -> unten -> links
    polys.append([T(x, y) for x, y in lower + upper])
    # offener Ring: Mittelpunkt (0, cy), r 13, großer Bogen mit Öffnung oben
    cy = -19 + math.sqrt(13**2 - 7**2)
    ts = math.atan2(-19 - cy, -7)                                     # ~ -122.6°
    te = math.atan2(-19 - cy, 7) - 2 * math.pi                        # ~ -417.4° (abnehmend über links, unten, rechts)
    m = 96
    ro = arc_pts(0, cy, 14.5, ts, te, m)
    ri = arc_pts(0, cy, 11.5, te, ts, m)
    ex, ey = 13 * math.cos(te), cy + 13 * math.sin(te)
    sx, sy = 13 * math.cos(ts), cy + 13 * math.sin(ts)
    cap_e = arc_pts(ex, ey, 1.5, te, te - math.pi, 10)[1:-1]
    cap_s = arc_pts(sx, sy, 1.5, ts + math.pi, ts, 10)[1:-1]
    polys.append([T(x, y) for x, y in ro + cap_e + ri + cap_s])
    # Tropfen: M0,33 C-5,40 -5,46 0,47 C5,46 5,40 0,33 Z
    d = bezier((0, 33), (-5, 40), (-5, 46), (0, 47), 28) + bezier((0, 47), (5, 46), (5, 40), (0, 33), 28)[1:-1]
    polys.append([T(x, y) for x, y in d])
    return polys


def fix_orientation(poly):
    a = 0.0
    for i in range(len(poly)):
        x0, y0 = poly[i]
        x1, y1 = poly[(i + 1) % len(poly)]
        a += x0 * y1 - x1 * y0
    return poly if a > 0 else poly[::-1]


def build_emblem(M):
    polys = [fix_orientation(p) for p in emblem_polys()]
    bm = curve_relief('emblem', polys, STEIN_TOP - 0.02, 0.09, 0.022, M)
    return bm_to_object(bm, 'tab_emblem', [M['moonsilver']])


def build_perle(M):
    """Perle r 9 TU bei 12 Uhr auf r 282, zu gut einem Drittel in die Skala gesenkt.
    Objekt-Ursprung = Scheibenmittelpunkt: B dreht mit rotation.y = -angle*pi/180 (angle nach Vertrag 2)."""
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=64, v_segments=32, radius=PERLE_R)
    bmesh.ops.translate(bm, verts=bm.verts[:], vec=(0, 282 * TU, SKALA_TOP + PERLE_R * 0.30))
    ob = bm_to_object(bm, 'tab_perle', [M['gold']], sharp=False)
    return ob


# ---------------------------------------------------------------- Ringprofil
PROFILES = {
    # Vorschlag: feine 45°-Fasen, schmale Stufe innen
    'a': dict(bevelCm=0.035, bevelHCm=0.035, stepWCm=0.05, stepDCm=0.06, fugeCm=0.05),
    # Variante: breitere, flachere Fase (ca. 30°), tiefere Stufe
    'b': dict(bevelCm=0.08, bevelHCm=0.045, stepWCm=0.10, stepDCm=0.07, fugeCm=0.05),
}


def profile_cm(spec, width_cm):
    """Querschnitt eines Rings der Breite width_cm (r1-r0 in cm), x ab r0 (innen), y in cm ab Plattenoberseite.
    Im Uhrzeigersinn (x nach außen, y nach oben). Feste Maße in cm, nur die Lauffläche streckt sich."""
    f = spec['fugeCm'] / 2
    b, bh = spec['bevelCm'], spec['bevelHCm']
    sw, sd = spec['stepWCm'], spec['stepDCm']
    W = width_cm
    yb, yt = RING_BOT, RING_TOP
    return [(f, yb), (f, yt - sd), (f + sw, yt - sd), (f + sw, yt - bh), (f + sw + b, yt),
            (W - f - b, yt), (W - f, yt - bh), (W - f, yb)]


def profile_anchored(spec):
    """Dieselben Punkte als (Anker, Abstand cm, y cm): x = dx (innen) bzw. W - dx (außen)."""
    f = spec['fugeCm'] / 2
    b, bh = spec['bevelCm'], spec['bevelHCm']
    sw, sd = spec['stepWCm'], spec['stepDCm']
    yb, yt = RING_BOT, RING_TOP
    r = lambda v: round(v, 5)
    return [['inner', r(f), r(yb)], ['inner', r(f), r(yt - sd)], ['inner', r(f + sw), r(yt - sd)], ['inner', r(f + sw), r(yt - bh)],
            ['inner', r(f + sw + b), r(yt)], ['outer', r(f + b), r(yt)], ['outer', r(f), r(yt - bh)], ['outer', r(f), r(yb)]]


def write_profiles():
    ref_tu = 24.0
    ref_w = ref_tu * TU
    names = {'a': 'tab_ringprofil.json', 'b': 'tab_ringprofil_b.json'}
    for key, spec in PROFILES.items():
        pts = profile_cm(spec, ref_w)
        data = {
            'name': 'Ringprofil ' + ('Vorschlag A' if key == 'a' else 'Variante B'),
            'units': 'x: Anteil der Ringbreite 0..1 (innen -> aussen), y: cm ab Plattenoberseite',
            'order': 'clockwise (x nach aussen, y nach oben); fuer THREE.LatheGeometry umkehren (three erwartet gegen den Uhrzeigersinn)',
            'refWidthTU': ref_tu,
            'refWidthCm': round(ref_w, 5),
            'points': [[round(x / ref_w, 5), round(y, 5)] for x, y in pts],
            'topY': RING_TOP,
            'bottomY': RING_BOT,
            'bevelCm': spec['bevelCm'],
            'bevelHeightCm': spec['bevelHCm'],
            'stepWidthCm': spec['stepWCm'],
            'stepDepthCm': spec['stepDCm'],
            'fugeCm': spec['fugeCm'],
            'pointsAnchored': profile_anchored(spec),
            'recipe': ('Fuer einen Ring r0..r1 (TU): W = (r1-r0)/19 cm. Jeder Punkt in pointsAnchored [anker, dx, y]: x = dx bei inner, '
                       'x = W - dx bei outer; Radius = r0/19 + x (cm), Hoehe = y (cm, absolut). Fase, Stufe und halbe Fuge bleiben fest, '
                       'nur die flache Laufflaeche (Punkt 4 -> 5) streckt sich. points ist nur das Beispiel fuer refWidthTU, nicht skalieren. '
                       'Fertig umgesetzt in tab_ringprofil.mjs (ringGeometry/ringArrays): Querschnittkanten hart, Umlauf weich, Vorderseiten aussen, '
                       'x = r sin a, z = -r cos a, uv.x = a/360 ab 12 Uhr im Uhrzeigersinn, uv.y radial 0 innen .. 1 aussen. '
                       'THREE.LatheGeometry nicht direkt verwenden: sie glaettet die Profilecken, braucht gegen den Uhrzeigersinn und beginnt u bei 6 Uhr gegen den Uhrzeigersinn.'),
            'minWidthCm': round(2 * (spec['fugeCm'] / 2) + spec['stepWCm'] + 2 * spec['bevelCm'] + 0.05, 4),
        }
        txt = json.dumps(data, indent=1, ensure_ascii=False)
        import re
        txt = re.sub(r'\[\s+([^\[\]]+?)\s+\]', lambda m: '[' + re.sub(r'\s+', ' ', m.group(1)) + ']', txt)
        with open(os.path.join(ASSETS, names[key]), 'w') as fh:
            fh.write(txt + '\n')


def build_test_ring(M, spec, r0_tu, r1_tu, name, a_from=0.0, a_to=None, n=SEG):
    """Testring (nur Renders, nicht im GLB). Mit a_to ein offener Bogen mit Schnittflächen."""
    W = (r1_tu - r0_tu) * TU
    prof = [(r0_tu * TU + x, y) for x, y in profile_cm(spec, W)]
    bm = bmesh.new()
    loops = lathe_loops(prof, n, a_from, a_to)
    vs = [[bm.verts.new(p) for p in loop] for loop in loops]
    m = len(prof)
    cnt = len(loops[0])
    for k in range(m):
        a, b = vs[k], vs[(k + 1) % m]
        rng = range(cnt - 1) if a_to is not None else range(cnt)
        for i in rng:
            j = (i + 1) % cnt
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if a_to is not None:
        bm.faces.new([vs[k][0] for k in range(m)])
        bm.faces.new([vs[k][-1] for k in range(m)])
    return bm_to_object(bm, name, [M['marble']])


# ---------------------------------------------------------------- Szene
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.unit_settings.system = 'METRIC'
    sc.unit_settings.scale_length = 0.01   # 1 BU wird als cm angezeigt
    sc.unit_settings.length_unit = 'CENTIMETERS'


def build_all(pilaster='a'):
    M = materials()
    objs = [build_platte(M), build_rahmen(M), build_pilaster(M, pilaster), build_scheibenbett(M),
            build_skala(M), build_stein(M), build_emblem(M), build_perle(M)]
    return M, objs


def export_glb(path, objs):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=True, export_apply=True,
                              export_yup=True, export_normals=True, export_texcoords=True,
                              export_materials='EXPORT', export_draco_mesh_compression_enable=False,
                              export_extras=False, export_cameras=False, export_lights=False)


def main():
    pil = os.environ.get('TAB_PILASTER', 'c')
    glb = os.environ.get('TAB_GLB', os.path.join(ASSETS, 'tablett.glb'))
    blend = os.environ.get('TAB_BLEND', os.path.join(HERE, 'tablett.blend'))
    os.makedirs(ASSETS, exist_ok=True)
    reset()
    M, objs = build_all(pil)
    export_glb(glb, objs)
    print('GLB', glb, os.path.getsize(glb))
    if blend:
        bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
        print('BLEND', blend)
    if os.environ.get('TAB_PROFILE', '1') == '1':
        write_profiles()
        print('Profile geschrieben')


if __name__ == '__main__':
    main()
