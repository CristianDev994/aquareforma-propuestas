#!/usr/bin/env python3
"""recursos3d.py — descarga y prepara los recursos 3D CC0 de assets/3d/ (HDRI y texturas PBR).

Uso (desde la raíz del repositorio; necesita red, numpy y Pillow):
    python3 tools/recursos3d.py            # descarga lo que falte y regenera assets/3d/CREDITOS.md
Fuentes: Poly Haven (https://polyhaven.com) y ambientCG (https://ambientcg.com). Las dos publican
todo su catálogo con licencia CC0 1.0 (dominio público, uso comercial permitido, sin atribución
obligatoria). Aun así, el script comprueba la ficha de cada recurso y lo apunta en CREDITOS.md.

Salida:
  assets/3d/hdri/<id>_1k.hdr, <id>_512.hdr      iluminación (IBL) para escritorio y móvil
  assets/3d/hdri/<id>_fondo_4k.jpg, _fondo_2k.jpg cielo visible (versión «tonemapped» de Poly Haven)
  assets/3d/texturas/<nombre>/color_1k.webp, normal_1k.jpg, arm_1k.jpg (+ _512)
      color: sRGB · normal: OpenGL (Y+) · arm: R = oclusión, G = rugosidad, B = metal (lineales)
"""
import io, json, os, struct, sys, urllib.request, zipfile, datetime
import numpy as np
from PIL import Image, ImageFile
ImageFile.MAXBLOCK = 1 << 25  # JPEG progresivo y optimizado de imágenes grandes

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEST = os.path.join(RAIZ, 'assets', '3d')
CACHE = os.environ.get('RECURSOS_CACHE', '/tmp/recursos3d-cache')
UA = {'User-Agent': 'Mozilla/5.0 (recursos3d.py; descarga de recursos CC0)'}

HDRIS = [
    # (id de Poly Haven, uso, ¿fondo visible?)
    ('kloofendal_48d_partly_cloudy_puresky', 'Día con nubes: luz y cielo de mediodía', True),
    ('kloppenheim_06_puresky', 'Hora dorada: atardecer cálido con nubes', True),
    ('qwantani_dusk_2_puresky', 'Hora azul: anochecer rosado', True),
    ('qwantani_moon_noon_puresky', 'Base para la noche (oscurecer en la escena)', False),
]
TEXTURAS = [
    # (nombre en el repo, fuente, id, uso)
    ('revoco-blanco', 'ambientcg', 'Plaster001', 'Revoco / enfoscado blanco de fachada'),
    ('caliza-pavimento', 'ambientcg', 'Tiles143', 'Pavimento de piedra caliza en piezas rectangulares'),
    ('travertino', 'ambientcg', 'Travertine009', 'Piedra clara para coronación (albardilla)'),
    ('cesped', 'ambientcg', 'Grass005', 'Césped corto'),
    ('hormigon-proyectado', 'polyhaven', 'rough_concrete', 'Gunitado (hormigón proyectado)'),
    ('hormigon-encofrado', 'polyhaven', 'concrete_wall_008', 'Hormigón visto: forjados, pilares'),
    ('tierra', 'polyhaven', 'brown_mud_dry', 'Tierra de excavación'),
    ('acero-oxidado', 'polyhaven', 'rust_coarse_01', 'Ferralla (acero corrugado oxidado)'),
    ('madera-tecnica', 'polyhaven', 'wood_planks', 'Tarima / madera técnica'),
    ('grava', 'polyhaven', 'clean_pebbles', 'Grava de jardín'),
    ('corteza-palmera', 'polyhaven', 'palm_tree_bark', 'Tronco de palmera'),
    ('corteza-olivo', 'polyhaven', 'bark_brown_02', 'Tronco de olivo y otros árboles'),
]


def get(url, cache_name=None):
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, cache_name or url.split('/')[-1].split('?')[0])
    if os.path.exists(p) and os.path.getsize(p) > 0:
        return open(p, 'rb').read()
    req = urllib.request.Request(url, headers=UA)
    data = urllib.request.urlopen(req, timeout=300).read()
    open(p, 'wb').write(data)
    return data


def getjson(url):
    return json.loads(urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=60).read())


# ---------- Radiance .hdr (RGBE) ----------
def leer_hdr(data):
    f = io.BytesIO(data)
    linea = f.readline()
    if not linea.startswith(b'#?'):
        raise ValueError('no es un .hdr')
    while True:
        linea = f.readline().strip()
        if linea == b'':
            break
    dims = f.readline().split()
    h, w = int(dims[1]), int(dims[3])
    img = np.zeros((h, w, 4), np.uint8)
    for y in range(h):
        cab = f.read(4)
        if cab[0] == 2 and cab[1] == 2 and (cab[2] << 8 | cab[3]) == w:
            for c in range(4):
                x = 0
                fila = img[y, :, c]
                while x < w:
                    n = f.read(1)[0]
                    if n > 128:
                        n -= 128
                        v = f.read(1)[0]
                        fila[x:x + n] = v
                    else:
                        fila[x:x + n] = np.frombuffer(f.read(n), np.uint8)
                    x += n
        else:  # sin RLE
            resto = f.read(w * 4 - 4)
            img[y] = np.frombuffer(cab + resto, np.uint8).reshape(w, 4)
    rgbe = img.astype(np.float32)
    e = rgbe[..., 3]
    escala = np.where(e > 0, np.ldexp(1.0, (e - 136).astype(np.int32)), 0.0)
    return rgbe[..., :3] * escala[..., None]


def escribir_hdr(rgb, ruta):
    h, w, _ = rgb.shape
    m = rgb.max(axis=2)
    mant, ex = np.frexp(m)
    valido = m > 1e-32
    esc = np.where(valido, mant * 256.0 / np.maximum(m, 1e-32), 0.0)
    rgbe = np.zeros((h, w, 4), np.uint8)
    rgbe[..., :3] = np.clip(rgb * esc[..., None], 0, 255).astype(np.uint8)
    rgbe[..., 3] = np.where(valido, ex + 128, 0).astype(np.uint8)
    out = io.BytesIO()
    out.write(b'#?RADIANCE\nFORMAT=32-bit_rle_rgbe\n\n')
    out.write(f'-Y {h} +X {w}\n'.encode())
    for y in range(h):
        out.write(bytes([2, 2, w >> 8, w & 255]))
        for c in range(4):
            fila = rgbe[y, :, c]
            x = 0
            while x < w:
                # tramo repetido
                n = 1
                while x + n < w and n < 127 and fila[x + n] == fila[x]:
                    n += 1
                if n >= 4:
                    out.write(bytes([128 + n, fila[x]]))
                    x += n
                    continue
                # tramo literal
                ini = x
                x += 1
                while x < w and x - ini < 128:
                    if x + 3 < w and fila[x] == fila[x + 1] == fila[x + 2] == fila[x + 3]:
                        break
                    x += 1
                out.write(bytes([x - ini]))
                out.write(fila[ini:x].tobytes())
    open(ruta, 'wb').write(out.getvalue())


def reducir(rgb, w, h):
    # promedio por cajas (las dimensiones son potencias de 2)
    fy, fx = rgb.shape[0] // h, rgb.shape[1] // w
    return rgb[:h * fy, :w * fx].reshape(h, fy, w, fx, 3).mean(axis=(1, 3))


# ---------- texturas ----------
def guardar_tex(carpeta, nombre, img, modo, tam):
    img = img.resize((tam, tam), Image.LANCZOS)
    suf = '1k' if tam == 1024 else str(tam)
    if modo == 'color':
        img.convert('RGB').save(os.path.join(carpeta, f'color_{suf}.webp'), 'WEBP', quality=84, method=6)
    else:  # normal / arm: JPEG sin submuestreo de croma (los canales llevan datos independientes)
        calidad = 86 if modo == 'normal' else 80
        img.convert('RGB').save(os.path.join(carpeta, f'{modo}_{suf}.jpg'), 'JPEG', quality=calidad,
                                subsampling=0, optimize=True, progressive=True)


def tex_polyhaven(id_):
    files = getjson(f'https://api.polyhaven.com/files/{id_}')
    info = getjson(f'https://api.polyhaven.com/info/{id_}')
    def url(mapa):
        return files[mapa]['1k']['jpg']['url']
    color = Image.open(io.BytesIO(get(url('Diffuse'), f'{id_}_diff_1k.jpg')))
    normal = Image.open(io.BytesIO(get(url('nor_gl'), f'{id_}_nor_gl_1k.jpg')))
    if 'arm' in files:
        arm = Image.open(io.BytesIO(get(url('arm'), f'{id_}_arm_1k.jpg'))).convert('RGB')
    else:
        r = Image.open(io.BytesIO(get(url('Rough'), f'{id_}_rough_1k.jpg'))).convert('L')
        ao = Image.open(io.BytesIO(get(url('AO'), f'{id_}_ao_1k.jpg'))).convert('L') if 'AO' in files else Image.new('L', r.size, 255)
        arm = Image.merge('RGB', (ao, r, Image.new('L', r.size, 0)))
    autores = ', '.join(f'{k} ({v})' for k, v in info.get('authors', {}).items())
    return color, normal, arm, autores, f'https://polyhaven.com/a/{id_}'


def tex_ambientcg(id_):
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={id_}_1K-JPG.zip', f'{id_}_1K-JPG.zip')))
    nombres = z.namelist()
    def abrir(clave):
        for n in nombres:
            if n.endswith(f'_{clave}.jpg'):
                return Image.open(io.BytesIO(z.read(n)))
        return None
    color = abrir('Color')
    normal = abrir('NormalGL')
    r = abrir('Roughness').convert('L')
    ao = abrir('AmbientOcclusion')
    ao = ao.convert('L') if ao else Image.new('L', r.size, 255)
    met = abrir('Metalness')
    met = met.convert('L') if met else Image.new('L', r.size, 0)
    arm = Image.merge('RGB', (ao, r, met))
    return color, normal, arm, 'Lennart Demes (ambientCG)', f'https://ambientcg.com/view?id={id_}'


def main():
    os.makedirs(os.path.join(DEST, 'hdri'), exist_ok=True)
    os.makedirs(os.path.join(DEST, 'texturas'), exist_ok=True)
    creditos = []

    for id_, uso, fondo in HDRIS:
        info = getjson(f'https://api.polyhaven.com/info/{id_}')
        files = getjson(f'https://api.polyhaven.com/files/{id_}')
        hdr1k = get(files['hdri']['1k']['hdr']['url'], f'{id_}_1k.hdr')
        open(os.path.join(DEST, 'hdri', f'{id_}_1k.hdr'), 'wb').write(hdr1k)
        rgb = leer_hdr(hdr1k)
        escribir_hdr(reducir(rgb, 512, 256), os.path.join(DEST, 'hdri', f'{id_}_512.hdr'))
        if fondo:
            tm = Image.open(io.BytesIO(get(files['tonemapped']['url'], f'{id_}_tonemapped.jpg'))).convert('RGB')
            for w, suf in ((4096, '4k'), (2048, '2k')):
                tm.resize((w, w // 2), Image.LANCZOS).save(
                    os.path.join(DEST, 'hdri', f'{id_}_fondo_{suf}.jpg'), 'JPEG', quality=82,
                    optimize=True, progressive=True)
        autores = ', '.join(f'{k} ({v})' for k, v in info.get('authors', {}).items())
        creditos.append(('HDRI', id_, info.get('name', id_), autores, f'https://polyhaven.com/a/{id_}', uso))
        print('HDRI', id_, 'ok')

    for nombre, fuente, id_, uso in TEXTURAS:
        carpeta = os.path.join(DEST, 'texturas', nombre)
        os.makedirs(carpeta, exist_ok=True)
        color, normal, arm, autores, url = (tex_polyhaven if fuente == 'polyhaven' else tex_ambientcg)(id_)
        for tam in (1024, 512):
            guardar_tex(carpeta, 'color', color, 'color', tam)
            guardar_tex(carpeta, 'normal', normal, 'normal', tam)
            guardar_tex(carpeta, 'arm', arm, 'arm', tam)
        creditos.append(('Textura', nombre, id_, autores, url, uso))
        print('Textura', nombre, 'ok')

    lineas = [
        '# Créditos de los recursos 3D',
        '',
        'Todos los recursos de esta carpeta tienen licencia **CC0 1.0 Universal** (dominio público):',
        'se pueden usar en una web comercial, modificar y redistribuir sin pedir permiso ni citar.',
        'Se citan igualmente por transparencia. Se descargaron con `tools/recursos3d.py`, que también',
        'los reduce a tamaños web. Poly Haven y ambientCG publican todo su catálogo con CC0:',
        '',
        '- Poly Haven: https://polyhaven.com/license',
        '- ambientCG: https://docs.ambientcg.com/license/',
        '',
        '| Tipo | Archivo(s) | Recurso original | Autoría | Origen | Uso |',
        '|---|---|---|---|---|---|',
    ]
    for tipo, archivo, nombre, autores, url, uso in creditos:
        ruta = f'`hdri/{archivo}_*`' if tipo == 'HDRI' else f'`texturas/{archivo}/`'
        lineas.append(f'| {tipo} | {ruta} | {nombre} | {autores} | {url} | {uso} |')
    lineas += [
        '',
        'Los renders 3D que usan estos recursos son **ilustrativos**: no son obras de Aquareforma.',
        '',
        f'Última descarga: {datetime.date.today().isoformat()}.',
        '',
    ]
    open(os.path.join(DEST, 'CREDITOS.md'), 'w').write('\n'.join(lineas))
    print('CREDITOS.md escrito')


if __name__ == '__main__':
    main()
