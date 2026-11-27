"""Kontroll-Renders für Seeker (nicht im Repo abgelegt). Cycles auf CPU.
Aufruf: /root/b42/bin/python 3d/blender/render_e.py <ausgabeordner> [teil ...]
Teile: kontakt_a kontakt_b profil emblem pilaster (Vorgabe: alle)
Beschriftung danach mit 3d/tests/e_label.py (PIL, System-Python).
"""
import bpy
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import build_tablet as B  # noqa: E402

TU = B.TU
OUT = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/out/e'
PARTS = sys.argv[2:] or ['kontakt_a', 'kontakt_b', 'profil', 'emblem', 'pilaster']
RING_EDGES = [76, 102, 128, 154, 180, 206, 235, 264]
SAMPLES = int(os.environ.get('E_SAMPLES', '48'))


def setup(res=800, resy=None):
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = SAMPLES
    sc.cycles.use_denoising = True
    try:
        sc.cycles.denoiser = 'OPENIMAGEDENOISE'
    except Exception:
        pass
    sc.cycles.max_bounces = 6
    sc.render.resolution_x = res
    sc.render.resolution_y = resy or res
    sc.render.film_transparent = False
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Medium High Contrast'
    w = bpy.data.worlds.new('w')
    sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes['Background']
    bg.inputs['Color'].default_value = (0.20, 0.22, 0.30, 1)
    bg.inputs['Strength'].default_value = 0.6
    # kühles Licht: große Fläche oben links, schwaches Gegenlicht
    def area(name, loc, rot, size, power, col):
        ld = bpy.data.lights.new(name, 'AREA')
        ld.size = size
        ld.energy = power
        ld.color = col
        ob = bpy.data.objects.new(name, ld)
        ob.location = loc
        ob.rotation_euler = rot
        sc.collection.objects.link(ob)
        return ob
    area('key', (-60, 50, 110), (math.radians(-25), math.radians(-28), 0), 60, 1.8e5, (0.86, 0.90, 1.0))
    area('fill', (70, -40, 60), (math.radians(35), math.radians(45), 0), 80, 4.0e4, (0.75, 0.78, 0.95))
    # Tisch unter der Platte
    bpy.ops.mesh.primitive_plane_add(size=400, location=(0, 0, B.PLATE_BOT - 0.01))
    t = bpy.context.object
    m = bpy.data.materials.new('table')
    m.use_nodes = True
    m.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value = (0.05, 0.05, 0.07, 1)
    m.node_tree.nodes['Principled BSDF'].inputs['Roughness'].default_value = 0.6
    t.data.materials.append(m)


def tune_materials(M):
    """Nur für die Renders: etwas Marmor-Leben (Rauschen), damit die Flächen lesbar sind."""
    for key in ('marble', 'scale_face'):
        m = M[key]
        nt = m.node_tree
        bsdf = nt.nodes['Principled BSDF']
        noise = nt.nodes.new('ShaderNodeTexNoise')
        noise.inputs['Scale'].default_value = 0.35
        noise.inputs['Detail'].default_value = 8
        ramp = nt.nodes.new('ShaderNodeValToRGB')
        ramp.color_ramp.elements[0].position = 0.45
        ramp.color_ramp.elements[0].color = (0.74, 0.74, 0.78, 1)
        ramp.color_ramp.elements[1].position = 0.75
        ramp.color_ramp.elements[1].color = (0.93, 0.925, 0.94, 1)
        nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])
        nt.links.new(ramp.outputs['Color'], bsdf.inputs['Base Color'])
        bsdf.inputs['Subsurface Weight'].default_value = 0.15
        bsdf.inputs['Subsurface Radius'].default_value = (0.3, 0.3, 0.35)


def camera(loc, target, fov=20.0, name='cam'):
    cd = bpy.data.cameras.new(name)
    cd.angle = math.radians(fov)
    cd.clip_start = 1
    cd.clip_end = 2000
    ob = bpy.data.objects.new(name, cd)
    bpy.context.scene.collection.objects.link(ob)
    ob.location = loc
    d = [target[i] - loc[i] for i in range(3)]
    from mathutils import Vector
    ob.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
    bpy.context.scene.camera = ob
    return ob


def cam_tilt(tilt_deg, dist, fov=20.0, target=(0, 0, 0), az=0.0):
    """Kamera über dem Mittelpunkt, um tilt_deg aus der Senkrechten zum Betrachter (unten, -Y) gekippt."""
    t = math.radians(tilt_deg)
    a = math.radians(az)
    loc = (target[0] + dist * math.sin(t) * math.sin(a), target[1] - dist * math.sin(t) * math.cos(a), target[2] + dist * math.cos(t))
    return camera(loc, target, fov)


def render(path):
    bpy.context.scene.render.filepath = path
    bpy.ops.render.render(write_still=True)
    print('render', path)


def place_pilasters(ob):
    """Wie B: 4 Kopien, Drehung um die Hochachse in 90°-Schritten."""
    out = [ob]
    for k in (1, 2, 3):
        c = ob.copy()
        c.rotation_euler = (0, 0, k * math.pi / 2)
        bpy.context.scene.collection.objects.link(c)
        out.append(c)
    return out


def rings(M, spec):
    for i in range(len(RING_EDGES) - 1):
        B.build_test_ring(M, spec, RING_EDGES[i], RING_EDGES[i + 1], f'test_ring_{i}', n=256)


def scene_full(pil, prof):
    B.reset()
    M, objs = B.build_all(pil)
    tune_materials(M)
    place_pilasters(bpy.data.objects['tab_pilaster'])
    rings(M, B.PROFILES[prof])
    # Perle auf eine Beispielstellung (-42°) drehen, wie B es täte
    bpy.data.objects['tab_perle'].rotation_euler = (0, 0, math.radians(42))
    setup()
    return M


def do_kontakt(key):
    pil, prof = (('a', 'a') if key == 'kontakt_a' else ('b', 'b'))
    scene_full(pil, prof)
    cam_tilt(8, 128, 20)
    render(os.path.join(OUT, f'{key}_aufsicht.png'))
    cam_tilt(35, 118, 22)
    render(os.path.join(OUT, f'{key}_schraeg35.png'))


def do_profil():
    for prof in ('a', 'b'):
        B.reset()
        M = B.materials()
        tune_materials(M)
        # Bettstück und drei Testringe, offen bei 0° (Schnitt in der Ebene x = 0)
        edges = [150, 176, 202, 228]
        for i in range(3):
            B.build_test_ring(M, B.PROFILES[prof], edges[i], edges[i + 1], f'tr{i}', a_from=-25.0, a_to=0.0, n=64)
        # Mulde: Bettboden + Plattenwand als Klotz zur Orientierung
        import bmesh
        bm = bmesh.new()
        B.box_bm(bm, -9.0, 0.0, 140 * TU, 240 * TU, B.BED_FLOOR - 0.6, B.BED_FLOOR)
        B.bm_to_object(bm, 'bed_piece', [M['marble']])
        setup(1400, 640)
        bpy.data.objects['key'].location = (50, 120, 60)
        tgt = (0.0, 189 * TU, -0.12)
        camera((17.0, 189 * TU, 2.6), tgt, 16, 'pc')
        render(os.path.join(OUT, f'profil_{prof}.png'))


def do_emblem():
    B.reset()
    M, objs = B.build_all('a')
    tune_materials(M)
    rings(M, B.PROFILES['a'])
    setup(900)
    cam_tilt(28, 26, 18)
    render(os.path.join(OUT, 'emblem_schraeg.png'))
    cam_tilt(3, 30, 16)
    render(os.path.join(OUT, 'emblem_aufsicht.png'))


def do_pilaster():
    for pil in os.environ.get('E_PILASTER', 'a b').split():
        B.reset()
        M, objs = B.build_all(pil)
        tune_materials(M)
        rings(M, B.PROFILES['a'])
        setup(900)
        tgt = (0, 371 * TU, 1.6)
        camera((7.0, 371 * TU - 13.0, 9.0), tgt, 18, 'pc')
        render(os.path.join(OUT, f'pilaster_{pil}_schraeg.png'))
        camera((0.0, 371 * TU - 1.0, 14.0), (0, 371 * TU, 0.5), 18, 'pt')
        render(os.path.join(OUT, f'pilaster_{pil}_aufsicht.png'))


if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for p in PARTS:
        if p.startswith('kontakt'):
            do_kontakt(p)
        elif p == 'profil':
            do_profil()
        elif p == 'emblem':
            do_emblem()
        elif p == 'pilaster':
            do_pilaster()
