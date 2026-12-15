# Tira de miniaturas para la barra del reproductor: un fotograma cada PASO segundos, derecho según la pista de giro
# (de 90 en 90 grados) y entero dentro de una celda cuadrada. Escribe video-<nombre>-tira.webp y dice qué atributos
# data-tira* lleva el botón del vídeo en la página.
# Uso: python miniaturas.py FFMPEG VIDEO NOMBRE [pista-<nombre>.json | -] [carpeta de salida] [paso] [celda] [calidad]
import json, math, os, re, subprocess, sys
from PIL import Image

arg = sys.argv[1:] + [''] * 8
FF, VIDEO, NOMBRE = arg[0], arg[1], arg[2]
PISTA = arg[3] if arg[3] and arg[3] != '-' else None
SALIDA = arg[4] or '05-tu-primer-chapuzon/img/obras'
PASO = float(arg[5] or 1)
CELDA = int(arg[6] or 160)
CALIDAD = int(arg[7] or 52)
COLUMNAS = 10


def angulo(giros, t):   # como js/visor.js: interpolación lineal entre puntos
    if not giros or t <= giros[0][0]:
        return giros[0][1] if giros else 0
    for (t0, a0), (t1, a1) in zip(giros, giros[1:]):
        if t <= t1:
            return a0 + (a1 - a0) * (t - t0) / ((t1 - t0) or 1)
    return giros[-1][1]



def medio(x):   # redondea como Math.round, que es lo que hace el visor al recortar la celda
    return int(math.floor(x + 0.5))


info = subprocess.run([FF, '-hide_banner', '-i', VIDEO], capture_output=True, text=True, encoding='utf-8', errors='replace').stderr
w, h = map(int, re.search(r'Video:.*?\b(\d{2,5})x(\d{2,5})\b', info).groups())
hh, mm, ss = re.search(r'Duration: (\d+):(\d+):([\d.]+)', info).groups()
duracion = int(hh) * 3600 + int(mm) * 60 + float(ss)
k = CELDA / max(w, h)
fw, fh = max(2, medio(w * k)), max(2, medio(h * k))
crudo = subprocess.run([FF, '-v', 'error', '-i', VIDEO, '-vf', f'fps=1/{PASO},scale={fw}:{fh}:flags=lanczos', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'],
                       capture_output=True, check=True).stdout
n = len(crudo) // (fw * fh * 3)
giros = None
if PISTA:
    g = json.load(open(PISTA, encoding='utf-8'))
    giros = g['giros'] if isinstance(g, dict) else g
filas = math.ceil(n / COLUMNAS)
hoja = Image.new('RGB', (min(n, COLUMNAS) * CELDA, filas * CELDA), (4, 16, 26))
for i in range(n):
    im = Image.frombytes('RGB', (fw, fh), crudo[i * fw * fh * 3:(i + 1) * fw * fh * 3])
    a = medio(angulo(giros, i * PASO) / 90) * 90 % 360 if giros else 0
    if a:   # en CSS los grados positivos giran en el sentido del reloj; en PIL, al revés
        im = im.rotate(-a, expand=True)
    hoja.paste(im, ((i % COLUMNAS) * CELDA + (CELDA - im.width) // 2, (i // COLUMNAS) * CELDA + (CELDA - im.height) // 2))
ruta = f'{SALIDA}/video-{NOMBRE}-tira.webp'
hoja.save(ruta, 'WEBP', quality=CALIDAD, method=6)
print(f'{ruta}: {n} miniaturas ({duracion:.1f} s), {hoja.width}x{hoja.height}, {os.path.getsize(ruta) // 1024} KB')
# Lo que el visor da por hecho si el botón no dice otra cosa (js/visor.js, datos())
extra = ''.join(f' data-tira-{c}="{v:g}"' for c, v, de_serie in (('paso', PASO, 1), ('celda', CELDA, 160), ('col', COLUMNAS, 10)) if v != de_serie)
print(f'Para el HTML: data-tira="img/obras/video-{NOMBRE}-tira.webp" data-tira-n="{n}"{extra}')
