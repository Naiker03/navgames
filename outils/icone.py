"""Dessine src/icone.ico (et un aperçu si un chemin est donné)."""
import os, sys
from PIL import Image, ImageDraw
R = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'icone.ico')
S = 1024
im = Image.new('RGBA', (S, S), (0, 0, 0, 0))
d = ImageDraw.Draw(im)
FOND, VIF = '#1a2026', '#f2b544'
d.rounded_rectangle((16, 16, S - 16, S - 16), 210, fill=FOND)
# manette : corps et deux poignées
d.rounded_rectangle((150, 310, 874, 640), 165, fill=VIF)
d.polygon([(152, 470), (420, 600), (330, 740), (250, 800), (160, 790), (112, 700)], fill=VIF)
d.polygon([(872, 470), (604, 600), (694, 740), (774, 800), (864, 790), (912, 700)], fill=VIF)
d.ellipse((108, 620, 288, 800), fill=VIF)
d.ellipse((736, 620, 916, 800), fill=VIF)
# croix et boutons
d.rounded_rectangle((250, 445, 430, 505), 14, fill=FOND)
d.rounded_rectangle((310, 385, 370, 565), 14, fill=FOND)
d.ellipse((590, 455, 680, 545), fill=FOND)
d.ellipse((700, 385, 790, 475), fill=FOND)
T = [16, 20, 24, 32, 40, 48, 64, 128, 256]
v = [im.resize((t, t), Image.LANCZOS) for t in T]
v[-1].save(R, sizes=[(t, t) for t in T], append_images=v[:-1])
if len(sys.argv) > 1:
    p = Image.new('RGB', (420, 280), '#c8ccd0')
    x = 10
    for i in (8, 5, 3, 0):
        p.paste(v[i], (x, 12), v[i]); x += T[i] + 14
    p.save(sys.argv[1])
