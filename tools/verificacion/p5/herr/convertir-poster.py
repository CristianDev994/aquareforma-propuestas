# Del PNG a 2x que devuelve eval/poster.js (report.json de qa-shot en gen1890/, gen390/ y gen768/) a los WebP de los
# pósters: @2x tal cual, @1.5x (solo escritorio) y 1x con Lanczos, más una vista JPG de cada uno. Los deja en la
# misma carpeta; copiarlos a 05-tu-primer-chapuzon/img/ ya es cambiar la web. Los de la etapa 4 se hicieron con
# calidad 72. Ronda 6: el de escritorio pasa de 1440 × 900 a 1890 × 900 (más ancho que casi cualquier ventana de
# escritorio, para que cover recorte por los lados y no amplíe: camara.js, encajePoster) y suma el de 1,5×.
# Uso: python3 convertir-poster.py [carpeta] [calidad]   (por defecto /tmp/aqf-bloc/p05/verif/poster y 72)
import base64, io, json, os, sys
from PIL import Image
O = (sys.argv[1] if len(sys.argv) > 1 else '/tmp/aqf-bloc/p05/verif/poster').rstrip('/') + '/'
calidad = int(sys.argv[2]) if len(sys.argv) > 2 else 72
# (ronda 6: y el de tableta en vertical, de 768 × 1024, a 1× y 2×: con el del teléfono, una tableta veía su tercio de
# arriba ampliado al doble y la grúa arrancaba en ese recorte)
for ancho, nombre, tam1, escalas in [('1890', 'poster-escritorio', (1890, 900), [2, 1.5, 1]), ('390', 'poster-movil', (390, 844), [2, 1]),
                                     ('768', 'poster-tableta', (768, 1024), [2, 1])]:
    try:
        d = json.load(open(O + 'gen' + ancho + '/report.json'))
    except FileNotFoundError:
        print('falta', ancho); continue
    r = d['viewports'][ancho]['evalResult']
    png = base64.b64decode(r['png'].split(',', 1)[1])
    im = Image.open(io.BytesIO(png)).convert('RGB')
    print(ancho, 'lienzo', r['w'], r['h'], 'dpr', r['dpr'], '->', im.size)
    im.save(O + nombre + '@2x.png')
    dos = im if im.size == (tam1[0] * 2, tam1[1] * 2) else im.resize((tam1[0] * 2, tam1[1] * 2), Image.LANCZOS)
    salidas = [(dos if e == 2 else dos.resize((round(tam1[0] * e), round(tam1[1] * e)), Image.LANCZOS), '' if e == 1 else '@' + str(e) + 'x') for e in escalas]
    for img, suf in salidas:
        ruta = O + nombre + suf + '.webp'
        img.save(ruta, 'WEBP', quality=calidad, method=6)
        img.save(O + nombre + suf + '-vista.jpg', quality=88)
        print('  ', nombre + suf + '.webp', img.size, round(os.path.getsize(ruta) / 1024, 1), 'KB')
