# recorte.py entrada.jpg salida.jpg x0 y0 x1 y1 [escala]
import sys
from PIL import Image
a = sys.argv
im = Image.open(a[1]); x0, y0, x1, y1 = map(int, a[3:7]); s = float(a[7]) if len(a) > 7 else 1
c = im.crop((x0, y0, x1, y1))
if s != 1: c = c.resize((int(c.width * s), int(c.height * s)), Image.LANCZOS)
c.save(a[2], quality=92); print(a[2], c.size)
