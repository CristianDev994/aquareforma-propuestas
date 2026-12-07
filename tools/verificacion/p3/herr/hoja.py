# hoja.py <salida.jpg> <ancho_celda> <columnas> <img1> [<img2> ...]  → hoja de contactos con el nombre de cada carpeta
import sys, os
from PIL import Image, ImageDraw
sal, w, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
ims = [p for p in sys.argv[4:] if os.path.exists(p)]
celdas = []
for p in ims:
    im = Image.open(p).convert('RGB'); h = round(im.height * w / im.width); celdas.append((p, im.resize((w, h), Image.LANCZOS)))
if not celdas: sys.exit('nada')
hmax = max(c[1].height for c in celdas) + 22
filas = (len(celdas) + cols - 1) // cols
hoja = Image.new('RGB', (cols * (w + 8) + 8, filas * (hmax + 8) + 8), (40, 40, 40))
d = ImageDraw.Draw(hoja)
for i, (p, im) in enumerate(celdas):
    x, y = 8 + (i % cols) * (w + 8), 8 + (i // cols) * (hmax + 8)
    hoja.paste(im, (x, y + 22)); d.text((x + 4, y + 5), os.path.basename(os.path.dirname(p)) + '/' + os.path.basename(p), fill=(255, 255, 255))
hoja.save(sal, quality=88); print(sal, hoja.size)
