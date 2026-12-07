# Del PNG a 2x que devuelve eval/poster.js (report.json de qa-shot en gen1440/ y gen390/) a los WebP de los
# pósters: @2x tal cual y 1x con Lanczos, más una vista JPG de cada uno. Los deja en la misma carpeta; copiarlos
# a 05-tu-primer-chapuzon/img/ ya es cambiar la web. Los de la etapa 4 se hicieron con calidad 72.
# Uso: python3 convertir-poster.py [carpeta] [calidad]   (por defecto /tmp/aqf-bloc/p05/verif/poster y 72)
import base64, io, json, os, sys
from PIL import Image
O = (sys.argv[1] if len(sys.argv) > 1 else '/tmp/aqf-bloc/p05/verif/poster').rstrip('/') + '/'
calidad = int(sys.argv[2]) if len(sys.argv) > 2 else 72
for ancho, nombre, tam1 in [('1440', 'poster-escritorio', (1440, 900)), ('390', 'poster-movil', (390, 844))]:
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
    uno = dos.resize(tam1, Image.LANCZOS)
    for img, suf in [(dos, '@2x'), (uno, '')]:
        ruta = O + nombre + suf + '.webp'
        img.save(ruta, 'WEBP', quality=calidad, method=6)
        img.save(O + nombre + suf + '-vista.jpg', quality=88)
        print('  ', nombre + suf + '.webp', img.size, round(os.path.getsize(ruta) / 1024, 1), 'KB')
