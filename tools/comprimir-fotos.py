# Comprime las variantes pequeñas de las fotos de obra (las que se ven en la página): cada una se rehace desde la
# variante más grande de su foto (la del zoom, que no se toca), al mismo tamaño y con el mismo nombre, en WebP
# calidad 66 (método 6). Solo se cambia si pesa al menos un 3 % menos y no pierde calidad apreciable.
# Uso: python tools/comprimir-fotos.py 05-tu-primer-chapuzon/img/obras [--escribir]   (sin --escribir solo dice cuánto ahorraría;
#      la calidad se cambia con la variable CALIDAD)
import os, re, sys
from io import BytesIO
import numpy as np
from PIL import Image

D = sys.argv[1]
ESCRIBIR = '--escribir' in sys.argv
CALIDAD = int(os.environ.get("CALIDAD", "66"))

grupos = {}
for f in os.listdir(D):
    m = re.match(r'(.+)-(\d+)\.webp$', f)
    if not m or f.startswith('video-'):
        continue
    grupos.setdefault(m.group(1), []).append((int(m.group(2)), f))


def psnr(a, b):
    a = np.asarray(a, dtype=np.float32); b = np.asarray(b, dtype=np.float32)
    mse = float(((a - b) ** 2).mean())
    return 99.0 if mse == 0 else 10 * np.log10(255 ** 2 / mse)


antes = despues = 0
cambiadas = saltadas = 0
peor = []
for base, vs in sorted(grupos.items()):
    vs.sort()
    maestra = Image.open(os.path.join(D, vs[-1][1])).convert('RGB')
    for ancho, f in vs[:-1]:
        ruta = os.path.join(D, f)
        vieja = Image.open(ruta).convert('RGB')
        ref = maestra.resize(vieja.size, Image.LANCZOS)
        buf = BytesIO()
        ref.save(buf, 'WEBP', quality=CALIDAD, method=6)
        nueva = Image.open(BytesIO(buf.getvalue())).convert('RGB')
        b0, b1 = os.path.getsize(ruta), buf.tell()
        p0, p1 = psnr(vieja, ref), psnr(nueva, ref)
        antes += b0
        if b1 <= b0 * 0.97 and p1 >= p0 - 1.0:
            despues += b1
            cambiadas += 1
            peor.append((p1 - p0, f, b0, b1, p0, p1))
            if ESCRIBIR:
                open(ruta, 'wb').write(buf.getvalue())
        else:
            despues += b0
            saltadas += 1
peor.sort()
print(f'{cambiadas} variantes rehechas, {saltadas} se quedan como estaban')
print(f'variantes: {antes / 1e6:.2f} MB -> {despues / 1e6:.2f} MB ({100 * (1 - despues / antes):.0f} % menos)')
print('las que más calidad pierden (dB frente a la grande reducida):')
for d, f, b0, b1, p0, p1 in peor[:6]:
    print(f'  {f}: {b0 // 1024} -> {b1 // 1024} KB, PSNR {p0:.1f} -> {p1:.1f}')
print('modo:', 'ESCRITO' if ESCRIBIR else 'solo prueba (añade --escribir)')
