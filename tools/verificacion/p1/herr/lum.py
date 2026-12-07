# Luminancia relativa (WCAG) por zonas de una captura: media, p10, p50, p90
# Uso: python3 lum.py captura.jpg@x0,y0,x1,y1 [otra.jpg@...]
import sys
import numpy as np
from PIL import Image
def lin(c):
    c = c / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)
for ruta in sys.argv[1:]:
    partes = ruta.split('@')
    img = np.asarray(Image.open(partes[0]).convert('RGB')).astype(np.float64)
    h, w, _ = img.shape
    if len(partes) > 1:
        x0, y0, x1, y1 = [int(v) for v in partes[1].split(',')]
        img = img[y0:y1, x0:x1]
    L = lin(img)
    Y = 0.2126 * L[..., 0] + 0.7152 * L[..., 1] + 0.0722 * L[..., 2]
    p = np.percentile(Y, [10, 50, 90])
    rgb = img.reshape(-1, 3).mean(0)
    print(f"{ruta}: Y media {Y.mean():.3f} p10 {p[0]:.3f} p50 {p[1]:.3f} p90 {p[2]:.3f} · contraste blanco p50 {(1.05)/(p[1]+0.05):.1f}:1 · p90 {(1.05)/(p[2]+0.05):.1f}:1 · RGB medio {rgb.round(0)}")
