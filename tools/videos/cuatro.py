# Cada fotograma pedido, en sus cuatro giros (0, 90 horario, 180, 90 antihorario), para ver cuál está derecho
import subprocess, sys
from PIL import Image, ImageDraw
FF, VIDEO, SALIDA = sys.argv[1], sys.argv[2], sys.argv[3]
TIEMPOS = [float(x) for x in sys.argv[4].split(',')]
S = 150
filas = []
for t in TIEMPOS:
    raw = subprocess.run([FF, '-v', 'error', '-ss', str(t), '-i', VIDEO, '-frames:v', '1', '-vf', 'scale=-2:%d' % S, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], capture_output=True).stdout
    w = len(raw) // (S * 3)
    im = Image.frombuffer('RGB', (w, S), raw)
    filas.append((t, [im, im.rotate(-90, expand=True), im.rotate(180, expand=True), im.rotate(90, expand=True)]))
CELDA = S + 8
hoja = Image.new('RGB', (4 * CELDA + 60, len(filas) * CELDA), 'white')
d = ImageDraw.Draw(hoja)
for i, (t, ims) in enumerate(filas):
    d.text((4, i * CELDA + CELDA // 2), f'{t:.1f}s', fill=(200, 0, 0))
    for j, im in enumerate(ims):
        hoja.paste(im, (60 + j * CELDA + (CELDA - im.width) // 2, i * CELDA + (CELDA - im.height) // 2))
for j, txt in enumerate(['tal cual', '90 horario', '180', '90 antihorario']):
    d.text((60 + j * CELDA + 4, 2), txt, fill=(0, 0, 200))
hoja.save(SALIDA, quality=85)
print(SALIDA)
