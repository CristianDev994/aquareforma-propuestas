# contraste.py <img> nombre:x0,y0,x1,y1 ...  → contraste WCAG del trazo oscuro contra el fondo pegado a él (anillo de 2-4 px)
import sys
import numpy as np
from PIL import Image
def lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
im = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float64)
L = 0.2126 * lin(im[..., 0]) + 0.7152 * lin(im[..., 1]) + 0.0722 * lin(im[..., 2])
def dil(m, r):
    o = m.copy()
    for dy in range(-r, r + 1):
        for dx in range(-r, r + 1):
            if dx * dx + dy * dy > r * r + r: continue
            o |= np.roll(np.roll(m, dy, 0), dx, 1)
    return o
for arg in sys.argv[2:]:
    n, caja = arg.split(':'); x0, y0, x1, y1 = map(int, caja.split(','))
    sub = L[y0:y1, x0:x1]
    oscuro = np.percentile(sub, 6)                      # color del trazo: lo más oscuro de la caja
    trazo = sub <= oscuro * 1.6 + 0.004                 # píxeles de trazo (núcleo de la letra)
    borde = dil(trazo, 1)                               # antialias de la letra fuera del anillo
    anillo = dil(trazo, 4) & ~dil(trazo, 2) & ~borde
    lt = float(np.median(sub[trazo])); fondo = sub[anillo]
    cr = (fondo + 0.05) / (lt + 0.05)
    if fondo.size == 0: print(n, 'sin anillo'); continue
    lc = 0.0264                                         # --tinta #05304a (el color CSS del texto)
    cc = (fondo + 0.05) / (lc + 0.05)
    print(f'{n:10s} trazo L={lt:.3f} fondo L med={np.median(fondo):.3f} p95={np.percentile(fondo, 95):.3f} | trazo medido: med {np.median(cr):4.1f} p5 {np.percentile(cr, 5):4.1f} | color CSS: med {np.median(cc):4.1f} p5 {np.percentile(cc, 5):4.1f} p1 {np.percentile(cc, 1):4.1f}  (n={fondo.size})')
