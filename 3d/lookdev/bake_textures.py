#!/usr/bin/env python3
"""Backt die prozeduralen Texturen fuer das Leywielder-Tablett (Lookdev, Agent D).

Ausgabe nach 3d/textures/ (WebP):
  marble_mask_2048.webp    linear. R = Wolken/Koerper (0..1), G = Hauptadern, B = feine Adern.
                           Kein fertiges Farbbild: materials.js faerbt im Shader je Variante ein,
                           so traegt eine Datei alle Varianten und die Aderstaerke als Regler.
  marble_nr_2048.webp      linear. RG = Tangenten-Normale (xy, z wird im Shader rekonstruiert),
                           B = Rauheitsfaktor (multipliziert mit material.roughness).
  silver_brush_1024.webp   linear. RG = Normale des Schliffs (Strich entlang u), B = Rauheitsfaktor.
  inlay_color_1024.webp    sRGB. Dunkler Einlegestein (fast schwarz, violettgraue Wolken, matte Adern).
  cc0_marble019_color_2048.webp / cc0_marble019_nr_2048.webp   (nur mit --cc0 <ordner>)
                           ambientCG Marble019 (CC0 1.0), Farbe sRGB; NR wie oben gepackt.

Alles nahtlos kachelbar: das Rauschen entsteht im Frequenzraum (FFT ist periodisch),
Verzerrungen und Gradienten rechnen mit Umlauf. Fester Zufallssamen: gleiche Bytes bei jedem Lauf
(bis auf den WebP-Encoder selbst, der ist deterministisch bei gleicher Pillow-Version).

Aufruf:  python3 3d/lookdev/bake_textures.py [--cc0 /pfad/zu/Marble019/2K-JPG]
Braucht: numpy, scipy, Pillow mit WebP.
"""
import argparse, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import map_coordinates

SEED = 19271127
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'textures')


def spectral(rng, n, beta, kmin=1.0, kmax=None, aniso=(1.0, 1.0)):
    """Periodisches Rauschen mit Potenzspektrum k^-beta zwischen kmin und kmax (Zyklen je Kachel)."""
    kmax = kmax or n / 2
    w = rng.standard_normal((n, n))
    F = np.fft.fft2(w)
    f = np.fft.fftfreq(n) * n
    kx, ky = np.meshgrid(f * aniso[0], f * aniso[1])
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1e9
    filt = k ** (-beta / 2.0)
    filt *= 1.0 / (1.0 + np.exp(-(k - kmin) * 2.0))          # weicher Hochpass
    filt *= 1.0 / (1.0 + np.exp(np.minimum((k - kmax) / max(kmax * 0.08, 1), 60)))  # weicher Tiefpass
    filt[0, 0] = 0
    r = np.real(np.fft.ifft2(F * filt))
    return (r - r.mean()) / (r.std() + 1e-12)


def warp(field, dx, dy):
    """Feld an verschobenen Stellen lesen, mit Umlauf (bleibt nahtlos)."""
    n = field.shape[0]
    yy, xx = np.mgrid[0:n, 0:n].astype(np.float32)
    return map_coordinates(field, [yy + dy, xx + dx], order=1, mode='grid-wrap')


def smoothstep(a, b, x):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def normals_from_height(h, strength):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * 0.5 * strength
    gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * 0.5 * strength
    # Bild-y laeuft nach unten, three v nach oben (flipY): Normale y = +dh/dv = -dh/dy_bild
    nx, ny = -gx, gy
    nz = np.ones_like(h)
    l = np.sqrt(nx * nx + ny * ny + nz * nz)
    return nx / l, ny / l


def to8(a):
    return np.clip(np.round(a * 255), 0, 255).astype(np.uint8)


def save(arr, name, q, method=6, **kw):
    p = os.path.join(OUT, name)
    Image.fromarray(arr).save(p, 'WEBP', quality=q, method=method, **kw)
    print(f'{name:34s} {os.path.getsize(p)/1024:7.1f} KB')


def veins(rng, n, flow, amp, wpx, detail, feather):
    """Adern als Nulllinien von sin(Fluss + Verzerrung).

    Fluss mit ganzzahligen Frequenzen (bleibt periodisch) gibt lange, zusammenhaengende Adern;
    die Linienbreite wird ueber den Gradienten in Pixel umgerechnet (gleichmaessige Dicke),
    schwankt aber entlang der Ader, reisst ab und hat einen weichen Saum (feather).
    """
    S = n / 1024
    yy, xx = np.mgrid[0:n, 0:n] / n
    lo = spectral(rng, n, 3.6, kmin=1, kmax=24)
    hi = spectral(rng, n, 2.2, kmin=12, kmax=n / 10)
    f = np.sin(2 * np.pi * (flow[0] * xx + flow[1] * yy) + amp * lo + detail * hi)
    gx = (np.roll(f, -1, 1) - np.roll(f, 1, 1)) * 0.5
    gy = (np.roll(f, -1, 0) - np.roll(f, 1, 0)) * 0.5
    gm = np.sqrt(gx * gx + gy * gy)
    d = np.abs(f) / np.maximum(gm, 0.6 * np.median(gm))
    wm = wpx * S * (0.3 + 1.4 * smoothstep(-1.5, 1.8, spectral(rng, n, 3, kmin=1, kmax=10)))
    brk = 0.55 + 0.45 * smoothstep(-1, 1, spectral(rng, n, 2.0, kmin=20, kmax=n / 8))
    v = np.exp(-(d / wm) ** 2) * brk + feather * np.exp(-d / (5 * wm)) * brk
    vis = smoothstep(-0.6, 1.3, spectral(rng, n, 3, kmin=1, kmax=5))
    return np.clip(v * vis, 0, 1)


def bake_marble(rng, n=2048):
    from scipy.ndimage import gaussian_filter
    S = n / 1024
    main = veins(rng, n, (1, 2), 1.6, 2.0, 0.06, 0.30)
    fine = np.maximum(veins(rng, n, (3, 4), 2.4, 0.8, 0.25, 0.15),
                      veins(rng, n, (-4, 3), 2.8, 0.7, 0.25, 0.10)) * 0.75
    cloud = spectral(rng, n, 3.2, kmin=1, kmax=30)
    grain = spectral(rng, n, 1.0, kmin=150 * S, kmax=n / 2)
    # Wolken hellen/dunkeln den Koerper; um die Hauptadern ein grauer Schleier
    body = 0.5 + 0.16 * cloud + 0.02 * grain - 0.25 * gaussian_filter(main, 10 * S, mode='wrap')
    mask = np.dstack([to8(np.clip(body, 0, 1)), to8(main), to8(fine)])
    save(mask, 'marble_mask_2048.webp', 80)
    # Normalen: Adern liegen minimal tiefer (weicher, beim Polieren ausgewaschen), Korn nur angedeutet
    h = -1.0 * main - 0.5 * fine + 0.04 * grain
    nx, ny = normals_from_height(gaussian_filter(h, 0.7, mode='wrap').astype(np.float32), 0.9)
    rough = 0.72 + 0.22 * main + 0.10 * fine
    nr = np.dstack([to8(nx * 0.5 + 0.5), to8(ny * 0.5 + 0.5), to8(np.clip(rough, 0, 1))])
    save(nr, 'marble_nr_2048.webp', 78)
    return mask


def bake_silver(rng, n=1024):
    # Schliff: entlang u (x) sehr lang, quer fein; dazu wenige laengere Kratzer
    s = spectral(rng, n, 1.2, kmin=2, kmax=n / 2, aniso=(18.0, 1.0))
    s2 = spectral(rng, n, 2.2, kmin=1, kmax=30)
    h = 0.6 * s + 0.15 * s2
    nx, ny = normals_from_height(h.astype(np.float32), 0.35)
    rough = 0.75 + 0.12 * np.tanh(s2) + 0.05 * s
    nr = np.dstack([to8(nx * 0.5 + 0.5), to8(ny * 0.5 + 0.5), to8(np.clip(rough, 0, 1))])
    save(nr, 'silver_brush_1024.webp', 85)


def bake_inlay(rng, n=1024):
    cloud = spectral(rng, n, 3.2, kmin=1, kmax=40)
    fine = spectral(rng, n, 1.6, kmin=40, kmax=n / 2)
    v = veins(rng, n, (1, 1), 1.8, 1.6, 0.15, 0.35)
    t = np.clip(0.5 + 0.25 * cloud + 0.04 * fine, 0, 1)[..., None]
    dark = np.array([0.030, 0.026, 0.040])    # linear, fast schwarz mit Violettstich
    mid = np.array([0.070, 0.062, 0.090])
    vein = np.array([0.20, 0.19, 0.24])
    col = dark * (1 - t) + mid * t
    col = col * (1 - 0.55 * v[..., None]) + vein * 0.55 * v[..., None]
    srgb = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.power(np.clip(col, 0, 1), 1 / 2.4) - 0.055)
    save(to8(srgb), 'inlay_color_1024.webp', 85)


def bake_cc0(folder):
    """ambientCG Marble019 (CC0 1.0, https://ambientcg.com/view?id=Marble019) umpacken."""
    base = os.path.join(folder, 'Marble019_2K-JPG')
    col = Image.open(base + '_Color.jpg').convert('RGB')
    save(np.asarray(col), 'cc0_marble019_color_2048.webp', 82)
    nrm = np.asarray(Image.open(base + '_NormalGL.jpg').convert('RGB')).astype(np.float32) / 255
    rgh = np.asarray(Image.open(base + '_Roughness.jpg').convert('L')).astype(np.float32) / 255
    # Rauheit der Vorlage 0,13..0,59 (Mittel 0,37) auf Faktor um 0,75 bringen, wie die prozedurale
    rf = np.clip(0.75 * rgh / max(rgh.mean(), 1e-3), 0, 1)
    save(np.dstack([to8(nrm[..., 0]), to8(nrm[..., 1]), to8(rf)]), 'cc0_marble019_nr_2048.webp', 82)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('--cc0', help='Ordner mit Marble019_2K-JPG_*.jpg (ambientCG)')
    ap.add_argument('--only', choices=['marble', 'silver', 'inlay', 'cc0'])
    a = ap.parse_args()
    os.makedirs(OUT, exist_ok=True)
    # je Textur ein eigener, fester Samen: aendert man eine, bleiben die anderen gleich
    if a.only in (None, 'marble'): bake_marble(np.random.default_rng(SEED))
    if a.only in (None, 'silver'): bake_silver(np.random.default_rng(SEED + 1))
    if a.only in (None, 'inlay'): bake_inlay(np.random.default_rng(SEED + 2))
    if a.cc0 and a.only in (None, 'cc0'): bake_cc0(a.cc0)
