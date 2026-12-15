# Cartel (póster) de un vídeo: el fotograma del segundo pedido, derecho según su pista de giro, en WebP a 288 px
# de ancho y al doble (o al ancho del fotograma, si es menor).
# Uso: python cartel.py FFMPEG VIDEO NOMBRE SEGUNDO [pista-<nombre>.json | -] [carpeta de salida]
import json, subprocess, sys
from io import BytesIO
from PIL import Image

FF, VIDEO, NOMBRE, T = sys.argv[1], sys.argv[2], sys.argv[3], float(sys.argv[4])
PISTA = sys.argv[5] if len(sys.argv) > 5 and sys.argv[5] != '-' else None
SALIDA = sys.argv[6] if len(sys.argv) > 6 else '05-tu-primer-chapuzon/img/obras'


def angulo(giros, t):   # como js/visor.js: interpolación lineal entre puntos
    if t <= giros[0][0]:
        return giros[0][1]
    for (t0, a0), (t1, a1) in zip(giros, giros[1:]):
        if t <= t1:
            return a0 + (a1 - a0) * (t - t0) / ((t1 - t0) or 1)
    return giros[-1][1]


png = subprocess.run([FF, '-v', 'error', '-ss', str(T), '-i', VIDEO, '-frames:v', '1', '-f', 'image2pipe', '-c:v', 'png', '-'],
                     capture_output=True, check=True).stdout
im = Image.open(BytesIO(png)).convert('RGB')
if PISTA:
    g = json.load(open(PISTA, encoding='utf-8'))
    a = round(angulo(g['giros'] if isinstance(g, dict) else g, T) / 90) * 90 % 360
    if a:   # en CSS los grados positivos giran en el sentido del reloj; en PIL, al revés
        im = im.rotate(-a, expand=True)
for w in sorted({288, min(576, im.width)}):
    h = round(im.height * w / im.width)
    ruta = f'{SALIDA}/video-{NOMBRE}-cartel-{w}.webp'
    im.resize((w, h), Image.LANCZOS).save(ruta, 'WEBP', quality=74, method=6)
    print(ruta, f'{w}x{h}')
