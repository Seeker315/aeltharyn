"""Beschriftete Kontaktbögen aus den Renders von 3d/blender/render_e.py (PIL, System-Python).
Aufruf: python3 3d/tests/e_label.py /home/claude/out/e
"""
import glob
import os
import sys
from PIL import Image, ImageDraw, ImageFont

D = sys.argv[1] if len(sys.argv) > 1 else '/home/claude/out/e'
fp = (glob.glob('/usr/share/fonts/**/OpenSans*.ttf', recursive=True) + glob.glob('/usr/share/fonts/**/DejaVuSans.ttf', recursive=True))[0]
F = lambda s: ImageFont.truetype(fp, s)


def sheet(out, title, cells, cols, cw=None, sub=None):
    ims = [(Image.open(os.path.join(D, f)).convert('RGB'), lab) for f, lab in cells if os.path.exists(os.path.join(D, f))]
    if not ims:
        return
    w = cw or ims[0][0].width
    ims = [(im.resize((w, int(im.height * w / im.width))), lab) for im, lab in ims]
    h = max(im.height for im, _ in ims)
    rows = (len(ims) + cols - 1) // cols
    top = 70 if not sub else 100
    S = Image.new('RGB', (cols * w + (cols + 1) * 12, top + rows * (h + 44) + 12), (24, 24, 32))
    d = ImageDraw.Draw(S)
    d.text((14, 14), title, font=F(30), fill=(235, 232, 245))
    if sub:
        d.text((14, 56), sub, font=F(20), fill=(185, 180, 205))
    for i, (im, lab) in enumerate(ims):
        x = 12 + (i % cols) * (w + 12)
        y = top + (i // cols) * (h + 44)
        S.paste(im, (x, y))
        d.text((x + 4, y + h + 6), lab, font=F(22), fill=(220, 215, 235))
    S.save(os.path.join(D, out))
    print(os.path.join(D, out))


sheet('kontaktbogen_A.png', 'Kombination 1: Pilaster A kanneliert (tablett_pilaster_a.glb), Ringprofil A (Vorschlag)',
      [('kontakt_a_aufsicht.png', 'Aufsicht, 8 Grad geneigt, FOV 20'), ('kontakt_a_schraeg35.png', 'Schraeg 35 Grad')], 2,
      sub='Testringe nur fuer das Bild (ohne Gravur), Perle auf -42 Grad gedreht')
sheet('kontaktbogen_B.png', 'Kombination 2: Pilaster B Mondsichel (Vorschlag, tablett.glb), Ringprofil B (Alternative)',
      [('kontakt_b_aufsicht.png', 'Aufsicht, 8 Grad geneigt, FOV 20'), ('kontakt_b_schraeg35.png', 'Schraeg 35 Grad')], 2,
      sub='Testringe nur fuer das Bild (ohne Gravur), Perle auf -42 Grad gedreht')
sheet('ringprofil_vergleich.png', 'Ringprofil im Schnitt: drei Testringe in der Mulde (links innen, rechts aussen)',
      [('profil_a.png', 'A (Vorschlag, tab_ringprofil.json): Fase 0,035 cm 45 Grad, Stufe innen 0,05 x 0,06 cm, Fuge 0,05 cm, Hoehe 0,4 cm'),
       ('profil_b.png', 'B (tab_ringprofil_b.json): Fase 0,08 x 0,045 cm (flacher), Stufe innen 0,10 x 0,07 cm, Fuge 0,05 cm, Hoehe 0,4 cm')], 1)
sheet('emblem.png', 'Emblem (tab_emblem): Sichel als Schale, offener Ring, Tropfen; Relief 0,07 cm auf dem Stein',
      [('emblem_aufsicht.png', 'Aufsicht'), ('emblem_schraeg.png', 'Schraeg 28 Grad')], 2)
sheet('pilaster_vergleich.png', 'Pilaster (20 x 23 TU, auf dem Rahmen, Ansicht bei 12 Uhr)',
      [('pilaster_a_schraeg.png', 'A: kanneliert, schlichtes Kapitell, schraeg'), ('pilaster_a_aufsicht.png', 'A: von oben'),
       ('pilaster_b_schraeg.png', 'B (Vorschlag): glatt, Mondsichel-Kapitell, schraeg'), ('pilaster_b_aufsicht.png', 'B: von oben')], 2)
sheet('pilaster_abc.png', 'Pilaster A, B, C (C = Seekers Wahl: Kanneluren von A, Mondsichel-Kapitell von B; in tablett.glb)',
      [('pilaster_a_schraeg.png', 'A: kanneliert, schraeg'), ('pilaster_a_aufsicht.png', 'A: von oben'),
       ('pilaster_b_schraeg.png', 'B: glatt, Mondsichel, schraeg'), ('pilaster_b_aufsicht.png', 'B: von oben'),
       ('pilaster_c_schraeg.png', 'C: kanneliert + Mondsichel, schraeg'), ('pilaster_c_aufsicht.png', 'C: von oben')], 2, cw=600,
      sub='Kanneluren tiefer als A (Halbkreis r 2,2 TU statt 0,7 x 1,9); von oben deckt das Kapitell den Schaft ganz ab')
