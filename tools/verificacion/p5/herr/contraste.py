#!/usr/bin/env python3
# contraste.py — contraste del titular y la entradilla de la portada sobre el 3D (ronda 6), con el informe de
# herr/multi.mjs y estados/contraste.json: «con» es la portada tal cual y «sin», la misma sin el texto ni el halo
# (color transparente y sin text-shadow), con las cajas de cada letra del titular y de cada palabra de la
# entradilla. Por caja, el percentil 2 de la luminancia del fondo (el texto es oscuro: el peor caso es el fondo
# más oscuro) frente al color del texto, como WCAG. Umbral: 3:1 el titular (texto grande) y 4,5:1 la entradilla.
# Uso: python3 contraste.py <carpeta del informe> <ancho>
import json, sys
import numpy as np
from PIL import Image

d, W = sys.argv[1].rstrip('/'), sys.argv[2]
rep = json.load(open(f'{d}/report-{W}.json'))
st = {s['name']: s for s in rep['states']}
r = st['sin']['r']
img = np.asarray(Image.open(f"{d}/{st['sin']['shots'][0]}").convert('RGB')).astype(float) / 255


def lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


Y = (lin(img) * [0.2126, 0.7152, 0.0722]).sum(-1)


def lum_css(s):
    v = [float(x) for x in s[s.index('(') + 1:s.index(')')].split(',')[:3]]
    return float((lin(np.array(v) / 255) * [0.2126, 0.7152, 0.0722]).sum())


def medir(cajas, Lt, nombre, umbral):
    res = []
    for x, y, w, h, t in cajas:
        x0, y0, x1, y1 = [int(round(v * r['dpr'])) for v in (x, y, x + w, y + h)]
        x0, y0, x1, y1 = max(x0, 0), max(y0, 0), min(x1, Y.shape[1]), min(y1, Y.shape[0])
        if x1 <= x0 or y1 <= y0:
            continue
        Lb = np.percentile(Y[y0:y1, x0:x1].ravel(), 2)
        res.append(((Lb + 0.05) / (Lt + 0.05), t))
    res.sort()
    ok = 'bien' if res[0][0] >= umbral else 'FALLA'
    print(f"{W} {nombre}: mín {res[0][0]:.2f}:1 ({res[0][1]!r}), mediana {res[len(res) // 2][0]:.2f}:1, n={len(res)}"
          f" · umbral {umbral}:1, {ok}; peores: " + ', '.join(f"{c:.2f} {t!r}" for c, t in res[:5]))


medir(r['letras'], lum_css(r['col']), 'titular', 3.0)
medir(r['palabras'], lum_css(r['colL']), 'entradilla', 4.5)
