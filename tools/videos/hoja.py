# Hoja de fotogramas con su tiempo y el giro medido; con --enderezar, cada fotograma girado según la pista
# uso: python hoja.py FFMPEG VIDEO SALIDA.jpg PASO_S [desde] [hasta] [pista.json] [--enderezar]
import json, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

FF, VIDEO, SALIDA, PASO = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
DESDE = float(sys.argv[5]) if len(sys.argv) > 5 else 0.0
HASTA = float(sys.argv[6]) if len(sys.argv) > 6 else 1e9
PISTA = sys.argv[7] if len(sys.argv) > 7 and sys.argv[7] != '-' else None
ENDEREZAR = '--enderezar' in sys.argv
W, H = 126, 224
COLS = 10

cmd = [FF, '-v', 'error', '-ss', str(DESDE), '-i', VIDEO, '-t', str(HASTA - DESDE) if HASTA < 1e8 else '99999',
       '-vf', f'fps=1/{PASO},scale={W}:{H}', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-']
raw = subprocess.run(cmd, capture_output=True).stdout
n = len(raw) // (W * H * 3)
fr = [Image.frombuffer('RGB', (W, H), raw[i * W * H * 3:(i + 1) * W * H * 3]) for i in range(n)]

angulo = None
ES_CSS = False
if PISTA:
    d = json.load(open(PISTA))
    if 'acum' in d:
        tt, aa = np.array(d['t']), np.array(d['acum'])
        angulo = lambda t: float(np.interp(t, tt, aa))
    else:  # pista de giros [[t, grados], ...]
        ES_CSS = True
        k = np.array(d['giros'], float)
        angulo = lambda t: float(np.interp(t, k[:, 0], k[:, 1]))

L = max(W, H) if ENDEREZAR else W
CW, CH = L + 6, H + 6 + 16 if not ENDEREZAR else L + 22
filas = (n + COLS - 1) // COLS
hoja = Image.new('RGB', (COLS * CW, max(1, filas) * CH), 'white')
dib = ImageDraw.Draw(hoja)
for i, im in enumerate(fr):
    t = DESDE + i * PASO
    a = angulo(t) if angulo else None
    if ENDEREZAR and a is not None:
        im = im.rotate(-a if ES_CSS else a, expand=True, fillcolor=(255, 255, 255))   # PIL gira en sentido antihorario
    x, y = (i % COLS) * CW + 3, (i // COLS) * CH + 3
    hoja.paste(im, (x + (L - im.width) // 2 if ENDEREZAR else x, y + ((L - im.height) // 2 if ENDEREZAR else 0)))
    rot = f't={t:.1f}' + (f'  {a:.0f}°' if a is not None else '')
    dib.text((x, y + (L if ENDEREZAR else H) + 2), rot, fill=(200, 0, 0))
hoja.save(SALIDA, quality=85)
print(SALIDA, n, 'fotogramas')
