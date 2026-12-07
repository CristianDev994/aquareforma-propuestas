# Uso: python3 nitidez.py 'img1.jpg;img2.jpg' zona=x0,y0,x1,y1 [zona2=...]
import sys
import numpy as np
from PIL import Image
# Mide la "nitidez" de las causticas en una region de agua libre de texto:
# energia de alta frecuencia (varianza del laplaciano) y contraste local (p95-p5) de la luma.
def luma(p):
    a = np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
    return 0.2126*a[...,0] + 0.7152*a[...,1] + 0.0722*a[...,2]
def lap(y):
    return (-4*y[1:-1,1:-1] + y[:-2,1:-1] + y[2:,1:-1] + y[1:-1,:-2] + y[1:-1,2:])
regs = {k: tuple(map(int, v.split(','))) for k, v in (a.split('=') for a in sys.argv[2:])}
for p in sys.argv[1].split(';'):
    y = luma(p)
    out = []
    for k, (x0, y0, x1, y1) in regs.items():
        r = y[y0:y1, x0:x1]
        # suavizado 9x9 para separar la cáustica (media escala) del grano/junta (alta)
        from numpy.lib.stride_tricks import sliding_window_view as sw
        b = sw(np.pad(r, 4, mode='edge'), (9, 9)).mean(axis=(-1, -2))
        out.append(f"{k}: media {r.mean():.0f} p5 {np.percentile(r,5):.0f} p95 {np.percentile(r,95):.0f} lapvar {lap(r).var():.0f} contraste_9px(p95-p5 de la media local) {np.percentile(b,95)-np.percentile(b,5):.0f}")
    print(p.split('/aqf-bloc/')[-1]); print('  ' + '\n  '.join(out))
