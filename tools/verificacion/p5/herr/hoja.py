# uso: python3 hoja.py salida.jpg ancho_celda columnas img1 img2 ...
import sys
from PIL import Image, ImageDraw
sal, w, cols = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); imgs = sys.argv[4:]
ims = [Image.open(p).convert('RGB') for p in imgs]
h = int(w * ims[0].height / ims[0].width)
filas = (len(ims) + cols - 1) // cols
hoja = Image.new('RGB', (w * cols, h * filas), 'white')
for i, (p, im) in enumerate(zip(imgs, ims)):
    im = im.resize((w, int(w * im.height / im.width)))
    hoja.paste(im, ((i % cols) * w, (i // cols) * h))
    d = ImageDraw.Draw(hoja)
    t = p.split('/')[-2]
    d.rectangle([(i % cols) * w + 4, (i // cols) * h + 4, (i % cols) * w + 10 + 7 * len(t), (i // cols) * h + 20], fill='black')
    d.text(((i % cols) * w + 8, (i // cols) * h + 6), t, fill='yellow')
hoja.save(sal, quality=88)
