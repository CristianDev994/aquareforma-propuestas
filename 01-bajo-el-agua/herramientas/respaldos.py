#!/usr/bin/env python3
"""respaldos.py — saca del informe de qa-shot los PNG que renderiza herramientas/respaldos.js y los
convierte en las imágenes del respaldo sin WebGL (AVIF, WebP y JPG). Necesita Pillow con AVIF (≥ 11).

  python3 respaldos.py <report.json> <carpeta-png> [--nombre=agua-estatica --prof=0.42 --destino=img]
                      [--ancho=780]

Sin --nombre solo escribe los PNG (a tamaño CSS: el 2× se promedia por bloques de 2 × 2, que es el
supermuestreo; con --ancho, a ese ancho, también promediando) para elegir. Con --nombre escribe
<destino>/<nombre>.avif, .webp y .jpg del fotograma con ese --prof (el primero si no se da).
Los de serie: el horizontal, 1600 × 1000 desde 3200 × 2000 (--widths=1600 --height=1000 --dpr=2); el
vertical, 780 × 1688 desde 1170 × 2532 (--widths=390 --dpr=3 y --ancho=780: nítido en un móvil a 2×-3×).
Código propio.
"""
import base64, io, json, os, sys

from PIL import Image

CALIDAD = {'avif': 52, 'webp': 76, 'jpg': 80}


def opciones(args):
    o, pos = {}, []
    for a in args:
        if a.startswith('--') and '=' in a:
            k, v = a[2:].split('=', 1)
            o[k] = v
        else:
            pos.append(a)
    return o, pos


def main():
    o, pos = opciones(sys.argv[1:])
    if len(pos) < 2:
        print(__doc__)
        sys.exit(2)
    informe, carpeta = pos
    os.makedirs(carpeta, exist_ok=True)
    rep = json.load(open(informe))
    elegidas = []
    for ancho, vp in rep['viewports'].items():
        ev = vp.get('evalResult') or {}
        if ev.get('error'):
            print('error en', ancho, ev['error'])
            continue
        for im in ev.get('imagenes', []):
            png = Image.open(io.BytesIO(base64.b64decode(im['url'].split(',', 1)[1]))).convert('RGB')
            if 'ancho' in o:   # a un ancho dado: la media de lo que cae en cada píxel (filtro de caja)
                a = int(o['ancho'])
                png = png.resize((a, round(png.height * a / png.width)), Image.Resampling.BOX)
            else:
                k = max(1, round(png.width / ev['w']))
                if k > 1:
                    png = png.reduce(k)   # media de cada bloque k × k: el supermuestreo
            nombre = f"{ancho}-p{im['prof']}.png"
            png.save(os.path.join(carpeta, nombre))
            print('escrito', nombre, png.size)
            elegidas.append((im['prof'], png))
        meta = {k: v for k, v in ev.items() if k != 'imagenes'}
        json.dump(meta, open(os.path.join(carpeta, f'meta-{ancho}.json'), 'w'), indent=1, ensure_ascii=False)
    if 'nombre' not in o or not elegidas:
        return
    prof = float(o['prof']) if 'prof' in o else elegidas[0][0]
    img = next((p for v, p in elegidas if abs(v - prof) < 1e-6), elegidas[0][1])
    destino = o.get('destino', '.')
    os.makedirs(destino, exist_ok=True)
    base = os.path.join(destino, o['nombre'])
    img.save(base + '.avif', quality=int(o.get('avif', CALIDAD['avif'])), speed=2)
    img.save(base + '.webp', quality=int(o.get('webp', CALIDAD['webp'])), method=6)
    img.save(base + '.jpg', quality=int(o.get('jpg', CALIDAD['jpg'])), optimize=True, progressive=True, subsampling=2)
    for ext in ('avif', 'webp', 'jpg'):
        print(f'{base}.{ext}: {os.path.getsize(base + "." + ext) / 1024:.0f} KB')


if __name__ == '__main__':
    main()
