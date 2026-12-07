#!/usr/bin/env python3
"""Composiciones de antes y después para el PR (todas con el mismo estilo). Necesita Pillow.
Se ejecuta desde la raíz del repositorio y deja las imágenes en docs/capturas-mejora-3d/ (ver
docs/relevo/estado-entrega.md para los momentos y los nombres de archivo).

  python3 -I tools/relevo/componer.py vertical ANTES.jpg DESPUES.jpg SALIDA.jpg --titulo "Portada · escritorio 1440 px"
      escritorio: «Antes» encima y «Después» debajo, cada una a 1200 × 750
  python3 -I tools/relevo/componer.py lado ANTES.jpg DESPUES.jpg SALIDA.jpg --titulo "Portada · móvil 390 px"
      móvil: las dos de 390 × 844 una al lado de la otra
  python3 -I tools/relevo/componer.py tira F1.jpg F2.jpg F3.jpg F4.jpg SALIDA.jpg --titulo "La entrada (después)" --rotulos "0,6 s" "0,95 s" "1,2 s" "2,0 s"
      fotogramas de una animación, cada uno a 480 px de ancho (los verticales, a 300)
Opciones: --max-kb (300 para vertical, 260 para tira, 160 para lado), --etiquetas "Antes · v1 entregada" "Después · mejora 3D".
Sale en JPG progresivo; baja la calidad de 84 hasta 70 si hace falta para no pasar de --max-kb.
"""
import argparse, io, os, sys
from PIL import Image, ImageDraw, ImageFont

FONDO = (13, 43, 62)        # banda oscura
TEXTO = (255, 255, 255)
TENUE = (168, 196, 210)
ANTES = (92, 107, 120)      # pastilla gris
DESPUES = (16, 150, 170)    # pastilla turquesa
FUENTE = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
FUENTE_N = '/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf'
# Si no hay DejaVu (otra máquina), se prueba con estas (negrita, normal) antes de la de Pillow, que no
# tiene tildes: las composiciones del PR tienen que salir todas con la misma fuente.
OTRAS = [
    ('/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf', '/usr/share/fonts/truetype/liberation/LiberationSans-Regular.ttf'),
    ('/usr/share/fonts/truetype/noto/NotoSans-Bold.ttf', '/usr/share/fonts/truetype/noto/NotoSans-Regular.ttf'),
    ('C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/arial.ttf'),
    ('/System/Library/Fonts/Supplemental/Arial Bold.ttf', '/System/Library/Fonts/Supplemental/Arial.ttf'),
]

def fuente(px, negrita=True):
    for b, n in [(FUENTE, FUENTE_N)] + OTRAS:
        try:
            return ImageFont.truetype(b if negrita else n, px)
        except OSError:
            continue
    print('Aviso: sin DejaVu ni otra fuente conocida; la de Pillow no tiene tildes', file=sys.stderr)
    try:
        return ImageFont.load_default(px)  # Pillow ≥ 10.1
    except TypeError:
        return ImageFont.load_default()

def ajustar(im, w, h):
    """Escala y recorta al centro para llenar w × h sin deformar."""
    im = im.convert('RGB')
    r = max(w / im.width, h / im.height)
    nw, nh = round(im.width * r), round(im.height * r)
    im = im.resize((nw, nh), Image.LANCZOS)
    x, y = (nw - w) // 2, 0 if nh > h and im.height > im.width else (nh - h) // 2
    return im.crop((x, y, x + w, y + h))

def banda(w, h, texto, px, color=FONDO, pastilla=None, derecha=None):
    b = Image.new('RGB', (w, h), color)
    d = ImageDraw.Draw(b)
    f = fuente(px)
    x = 16
    if pastilla:
        tw = d.textlength(texto, font=f)
        d.rounded_rectangle((10, 7, 10 + tw + 20, h - 7), radius=(h - 14) // 2, fill=pastilla)
        x = 20
    d.text((x, h // 2), texto, font=f, fill=TEXTO, anchor='lm')
    if derecha:
        f2 = fuente(max(12, px - 6), False)
        d.text((w - 16, h // 2), derecha, font=f2, fill=TENUE, anchor='rm')
    return b

def guardar(im, salida, max_kb):
    for q in range(84, 69, -2):
        buf = io.BytesIO()
        im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True, subsampling=2 if q < 80 else 1)
        if buf.tell() <= max_kb * 1024 or q <= 70:
            break
    with open(salida, 'wb') as fh:
        fh.write(buf.getvalue())
    print(f'{salida}: {im.width} × {im.height}, {buf.tell() // 1024} KB, calidad {q}')

def vertical(a, b, salida, titulo, etiquetas, max_kb):
    W, H, BT, BE = 1200, 750, 52, 40
    lienzo = Image.new('RGB', (W, BT + 2 * (BE + H) + 6), FONDO)
    lienzo.paste(banda(W, BT, titulo, 26), (0, 0))
    y = BT
    for im, et, col in ((a, etiquetas[0], ANTES), (b, etiquetas[1], DESPUES)):
        lienzo.paste(banda(W, BE, et, 19, pastilla=col), (0, y)); y += BE
        lienzo.paste(ajustar(Image.open(im), W, H), (0, y)); y += H + 6
    guardar(lienzo.crop((0, 0, W, y - 6)), salida, max_kb)

def lado(a, b, salida, titulo, etiquetas, max_kb):
    W, H, G, BT, BE = 390, 844, 14, 52, 40
    ancho = 2 * W + G + 2 * 10
    lienzo = Image.new('RGB', (ancho, BT + BE + H + 10), FONDO)
    lienzo.paste(banda(ancho, BT, titulo, 22), (0, 0))
    for i, (im, et, col) in enumerate(((a, etiquetas[0], ANTES), (b, etiquetas[1], DESPUES))):
        x = 10 + i * (W + G)
        lienzo.paste(banda(W, BE, et, 17, pastilla=col), (x, BT))
        lienzo.paste(ajustar(Image.open(im), W, H), (x, BT + BE))
    guardar(lienzo, salida, max_kb)

def tira(fotos, salida, titulo, rotulos, max_kb):
    ims = [Image.open(f) for f in fotos]
    alto_vert = ims[0].height > ims[0].width
    w = 300 if alto_vert else 480
    h = round(w * ims[0].height / ims[0].width)
    G, BT, BE = 8, 52, 34
    ancho = len(ims) * w + (len(ims) + 1) * G
    lienzo = Image.new('RGB', (ancho, BT + BE + h + G), FONDO)
    lienzo.paste(banda(ancho, BT, titulo, 24), (0, 0))
    d = ImageDraw.Draw(lienzo)
    for i, im in enumerate(ims):
        x = G + i * (w + G)
        r = rotulos[i] if rotulos and i < len(rotulos) else ''
        d.text((x + 4, BT + BE // 2), r, font=fuente(17), fill=TEXTO, anchor='lm')
        lienzo.paste(ajustar(im, w, h), (x, BT + BE))
    guardar(lienzo, salida, max_kb)

def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('modo', choices=['vertical', 'lado', 'tira'])
    ap.add_argument('archivos', nargs='+')
    ap.add_argument('--titulo', required=True)
    ap.add_argument('--etiquetas', nargs=2, default=['Antes · v1 entregada', 'Después · mejora 3D'])
    ap.add_argument('--rotulos', nargs='*')
    ap.add_argument('--max-kb', type=int)
    o = ap.parse_args()
    *entrada, salida = o.archivos
    os.makedirs(os.path.dirname(os.path.abspath(salida)), exist_ok=True)
    if o.modo == 'tira':
        if not 2 <= len(entrada) <= 6: sys.exit('tira: de 2 a 6 fotogramas')
        tira(entrada, salida, o.titulo, o.rotulos, o.max_kb or 260)
    else:
        if len(entrada) != 2: sys.exit(f'{o.modo}: ANTES DESPUES SALIDA')
        (vertical if o.modo == 'vertical' else lado)(*entrada, salida, o.titulo, o.etiquetas, o.max_kb or (300 if o.modo == "vertical" else 160))

if __name__ == '__main__':
    main()
