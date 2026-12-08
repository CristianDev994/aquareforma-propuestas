#!/usr/bin/env python3
"""recursos3d.py — descarga, prepara y registra los recursos 3D CC0 de assets/3d/.

Uso (desde la raíz del repositorio; necesita Python 3 con numpy y Pillow, red y, para los modelos,
Node con npx):

  python3 tools/recursos3d.py
      Rehace lo que falte de lo registrado en assets/3d/recursos.json y regenera
      assets/3d/CREDITOS.md. Lo que ya está no se vuelve a descargar ni a escribir.

  python3 tools/recursos3d.py --anadir <tipo> <nombre> <fuente> <id> "<uso>" [opciones]
      Añade UN recurso: comprueba en su ficha que es CC0, lo descarga y lo prepara (solo ese),
      lo apunta en recursos.json y regenera CREDITOS.md.
        tipo    textura  material PBR («Material» de ambientCG o textura de Poly Haven)
                atlas    hojas o follaje con transparencia («Atlas» de ambientCG)
                modelo   modelo de Poly Haven → un único .glb optimizado para web
                hdri     cielo HDR de Poly Haven
        nombre  carpeta en el repo: minúsculas y guiones, en español (gresite-mosaico, maceta-barro)
        fuente  polyhaven | ambientcg (cualquier otra se rechaza)
        id      id en la fuente, el de la URL de su ficha (Tiles132A, planter_pot_clay)
        uso     para qué sirve, en una frase
      Opciones:
        --tamano=<m>        textura/atlas: lado real que cubre la textura, en metros (si la fuente
                            lo da, se apunta solo)
        --textura-max=<px>  modelo: lado máximo de sus texturas (1024; si pasa del peso, prueba 512)
        --simplificar=<r>   modelo: fracción de vértices que se conserva (0-1); por defecto solo se
                            limpia la malla sin perder forma
        --peso-max=<KB>     modelo: peso máximo del .glb (600); si no baja de ahí, se descarta
        --sin-fondo         hdri: solo iluminación, sin los JPG del cielo visible

  python3 tools/recursos3d.py --quitar <nombre> [tipo]
      Borra los archivos de un recurso registrado y su entrada, y regenera CREDITOS.md. Antes,
      comprueba con grep que ninguna propuesta lo usa.

  python3 tools/recursos3d.py --lista
      Lo registrado: tipo, nombre, peso y uso.

Ejemplos:
  python3 tools/recursos3d.py --anadir textura gresite-mosaico ambientcg Tiles132A "Gresite de piscina" --tamano=0.3
  python3 tools/recursos3d.py --anadir modelo maceta-barro polyhaven planter_pot_clay "Maceta de barro"

Varios agentes pueden llamarlo a la vez: todo lo que escribe va bajo un cerrojo de archivo
(aqf-recursos.lock en /tmp, o en la carpeta temporal de Windows) y recursos.json se relee dentro del
cerrojo. Las descargas se guardan en RECURSOS_CACHE (por defecto recursos3d-cache en esa misma carpeta)
para no repetirlas. Para rehacer un recurso,
borra sus archivos y lanza el script sin argumentos: regenera lo que falte de lo registrado.

Licencias: Poly Haven (https://polyhaven.com/license) y ambientCG (https://docs.ambientcg.com/license/)
publican todo su catálogo con CC0 1.0 (dominio público, uso comercial, sin atribución obligatoria).
Aun así, antes de descargar se comprueba la ficha de cada recurso y la prueba queda en recursos.json.
Los modelos se optimizan con glTF Transform (@gltf-transform/cli, licencia MIT) vía npx, que solo
se usa como herramienta.

Salida (rutas relativas a assets/3d/):
  hdri/<nombre>_1k.hdr, _512.hdr             iluminación (IBL) para escritorio y móvil
  hdri/<nombre>_fondo_4k.jpg, _fondo_2k.jpg   cielo visible (versión «tonemapped» de Poly Haven)
  hdri/soles.json                            dirección, color e irradiancia del sol de cada cielo
  texturas/<nombre>/color_1k.webp, normal_1k.jpg, arm_1k.jpg (+ _512)
      color: sRGB · normal: OpenGL (Y+) · arm: R = oclusión, G = rugosidad, B = metal (lineales)
  atlas/<nombre>/color_1k.webp (RGBA: color sRGB + opacidad), normal_1k.jpg, arm_1k.jpg (+ _512)
      mismo convenio; conservan la proporción del original (p. ej. 1024 × 512) y el color se
      extiende bajo lo transparente para que los mipmaps no oscurezcan los bordes
  modelos/<nombre>/<nombre>.glb              Meshopt + texturas WebP: en three.js, GLTFLoader con
                                             setMeshoptDecoder(MeshoptDecoder)
  recursos.json                              registro (fuente, autoría, licencia comprobada,
                                             archivos, pesos, tamaño real, triángulos…)
  CREDITOS.md                                se genera desde recursos.json
"""
import contextlib, csv, datetime, hashlib, io, json, math, os, re, shutil, subprocess, sys
import tempfile, time, urllib.error, urllib.request, zipfile
try:
    import fcntl
except ImportError:  # Windows: el cerrojo se hace con msvcrt
    fcntl = None
    import msvcrt
import numpy as np
from PIL import Image, ImageFile
ImageFile.MAXBLOCK = 1 << 25  # JPEG progresivo y optimizado de imágenes grandes

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# RECURSOS3D_DESTINO solo sirve para pruebas (regenerar en otra carpeta y comparar).
DEST = os.environ.get('RECURSOS3D_DESTINO') or os.path.join(RAIZ, 'assets', '3d')
# /tmp en Linux y macOS; en Windows (sin /tmp) la carpeta temporal del sistema, que es la /tmp de Git Bash
TMP = '/tmp' if os.path.isdir('/tmp') else tempfile.gettempdir()
CACHE = os.environ.get('RECURSOS_CACHE', os.path.join(TMP, 'recursos3d-cache'))
REGISTRO = os.path.join(DEST, 'recursos.json')
CREDITOS = os.path.join(DEST, 'CREDITOS.md')
SOLES = os.path.join(DEST, 'hdri', 'soles.json')
CERROJO = os.path.join(TMP, 'aqf-recursos.lock')
UA = {'User-Agent': 'Mozilla/5.0 (recursos3d.py; descarga de recursos CC0)'}
GLTF_TRANSFORM = '@gltf-transform/cli@4.5.1'  # MIT; versión fija para que el resultado se repita
PESO_MAX_GLB_KB = 600
PESO_OBJETIVO_TEXTURA_KB = 1024  # suma de color + normal + arm a 1k

TIPOS = ('hdri', 'textura', 'atlas', 'modelo')  # también es el orden de CREDITOS.md
CARPETA = {'hdri': 'hdri', 'textura': 'texturas', 'atlas': 'atlas', 'modelo': 'modelos'}
ETIQUETA = {'hdri': 'HDRI', 'textura': 'Textura', 'atlas': 'Atlas', 'modelo': 'Modelo'}
ARTICULO = {'hdri': 'un HDRI', 'textura': 'una textura', 'atlas': 'un atlas', 'modelo': 'un modelo'}
FUENTES = {'polyhaven': 'Poly Haven', 'ambientcg': 'ambientCG'}
FUENTES_DEL_TIPO = {'hdri': ('polyhaven',), 'textura': ('ambientcg', 'polyhaven'),
                    'atlas': ('ambientcg',), 'modelo': ('polyhaven',)}
CC0 = 'https://creativecommons.org/publicdomain/zero/1.0/'
SECCION_PROPIA = '## Recursos propios'  # sección de CREDITOS.md escrita a mano que se conserva


class Rechazo(Exception):
    """El recurso no se puede añadir (licencia, fuente, tipo o peso): mensaje para la persona."""


# ---------- red ----------
def _bajar(url, timeout):
    ultimo = None
    for intento in range(3):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=timeout).read()
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 404, 410):
                raise
            ultimo = e
        except (urllib.error.URLError, TimeoutError, ConnectionError) as e:
            ultimo = e
        time.sleep(3 * (intento + 1))
    raise ultimo


def get(url, cache_name=None, md5=None):
    """Descarga con caché en disco (y comprobación md5 si la fuente la da)."""
    os.makedirs(CACHE, exist_ok=True)
    p = os.path.join(CACHE, cache_name or url.split('/')[-1].split('?')[0])
    if os.path.exists(p) and os.path.getsize(p) > 0:
        data = open(p, 'rb').read()
        if md5 is None or hashlib.md5(data).hexdigest() == md5:
            return data
    data = _bajar(url, 300)
    if md5 and hashlib.md5(data).hexdigest() != md5:
        raise RuntimeError(f'descarga dañada (md5 distinto): {url}')
    os.makedirs(os.path.dirname(p), exist_ok=True)
    tmp = f'{p}.{os.getpid()}.parcial'
    open(tmp, 'wb').write(data)
    os.replace(tmp, p)
    return data


def getjson(url):
    return json.loads(_bajar(url, 60))


def gettext(url):
    return _bajar(url, 60).decode('utf-8', 'replace')


# ---------- licencia: solo Poly Haven y ambientCG, y solo si la ficha dice CC0 ----------
def ficha(fuente, id_):
    return f'https://polyhaven.com/a/{id_}' if fuente == 'polyhaven' else f'https://ambientcg.com/view?id={id_}'


def comprobar(tipo, fuente, id_):
    """Comprueba que el recurso existe, que es del tipo pedido y que su ficha declara CC0.
    Devuelve los datos de registro: id canónico, título, autoría, URL, licencia y extras."""
    hoy = datetime.date.today().isoformat()
    if fuente not in FUENTES:
        raise Rechazo(f'fuente «{fuente}» no admitida: solo Poly Haven (polyhaven) y ambientCG (ambientcg), '
                      'que publican todo con CC0')
    if fuente not in FUENTES_DEL_TIPO[tipo]:
        raise Rechazo(f'un recurso de tipo {tipo} solo puede venir de: {", ".join(FUENTES_DEL_TIPO[tipo])}')
    extra = {}
    if fuente == 'polyhaven':
        try:
            info = getjson(f'https://api.polyhaven.com/info/{id_}')
        except urllib.error.HTTPError as e:
            raise Rechazo(f'Poly Haven no tiene «{id_}» (HTTP {e.code})')
        tipo_ph = {0: 'hdri', 1: 'textura', 2: 'modelo'}.get(info.get('type'))
        if tipo_ph != tipo:
            raise Rechazo(f'«{id_}» es de tipo {tipo_ph} en Poly Haven, no {tipo}')
        url = ficha(fuente, id_)
        if not re.search(r'"license"\s*:\s*"https://creativecommons\.org/publicdomain/zero/1\.0/?"', gettext(url)):
            raise Rechazo(f'la ficha {url} no declara la licencia CC0: no se descarga')
        prueba = f'Ficha {url}: "license": "{CC0}" (CC0 1.0)'
        titulo = info.get('name', id_) if tipo in ('hdri', 'modelo') else id_
        autores = ', '.join(f'{k} ({v})' for k, v in info.get('authors', {}).items())
        dims = info.get('dimensions') or []
        if tipo == 'textura' and dims and dims[0]:
            extra['tamano_m'] = round(dims[0] / 1000, 3)  # Poly Haven da milímetros
    else:
        d = getjson(f'https://ambientcg.com/api/v2/full_json?id={id_}&include=displayData,dimensionsData')
        hallado = [a for a in d.get('foundAssets', []) if a.get('assetId', '').lower() == id_.lower()]
        if not hallado:
            raise Rechazo(f'ambientCG no tiene «{id_}»')
        a = hallado[0]
        id_ = a['assetId']
        tipo_acg = {'Material': 'textura', 'Atlas': 'atlas'}.get(a.get('dataType'))
        if tipo_acg != tipo:
            raise Rechazo(f'«{id_}» es «{a.get("dataType")}» en ambientCG; para {tipo} hace falta '
                          f'«{"Material" if tipo == "textura" else "Atlas"}»')
        url = ficha(fuente, id_)
        if not re.search(r'released under the\s+Creative Commons CC0', gettext(url), re.I):
            raise Rechazo(f'la ficha {url} no declara la licencia CC0: no se descarga')
        prueba = (f'Ficha {url}: «All assets are released under the Creative Commons CC0 license» '
                  '(y el recurso existe en la API de ambientCG)')
        titulo = id_
        autores = 'Lennart Demes (ambientCG)'
        if a.get('dimensionX'):
            extra['tamano_m'] = round(a['dimensionX'] / 100, 3)  # ambientCG da centímetros
    licencia = {'nombre': 'CC0 1.0 Universal', 'comprobada': hoy, 'prueba': prueba}
    return id_, {'titulo': titulo, 'autores': autores, 'url': url, 'licencia': licencia}, extra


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


def estimar_sol(rgb):
    """Sol de un HDRI equirectangular en el convenio de three.js (EquirectangularReflectionMapping,
    sin rotar el fondo): u = atan(z,x)/2π + 0.5, v = asin(y)/π + 0.5, fila 0 arriba.
    Si hay disco solar saturado (máximo > 50 × el percentil 99,97 de la luminancia), el sol son los
    píxeles con más del 5 % del máximo; si no (atardecer, sol velado), los 0,03 % más brillantes, e
    irradiancia_sol = 0 (la luz llega solo del cielo). Irradiancias relativas, sin calibrar, para
    equilibrar una DirectionalLight frente al IBL. Mismo criterio que las entradas ya escritas."""
    rgb = rgb.astype(np.float64)
    h, w, _ = rgb.shape
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722])
    lat = (0.5 - (np.arange(h) + 0.5) / h) * np.pi
    lon = ((np.arange(w) + 0.5) / w - 0.5) * 2 * np.pi
    LAT, LON = np.meshgrid(lat, lon, indexing='ij')
    X, Y, Z = np.cos(LON) * np.cos(LAT), np.sin(LAT), np.sin(LON) * np.cos(LAT)
    dw = (2 * np.pi / w) * (np.pi / h) * np.cos(LAT)
    n = int(math.ceil(h * w * 0.0003))
    orden = np.argsort(lum.ravel())[::-1]
    saturado = lum.max() > 50 * lum.ravel()[orden[n - 1]]
    if saturado:
        m = lum >= 0.05 * lum.max()
    else:
        m = np.zeros(h * w, bool)
        m[orden[:n]] = True
        m = m.reshape(h, w)
    peso = lum * dw * m
    d = np.array([(X * peso).sum(), (Y * peso).sum(), (Z * peso).sum()])
    d /= np.linalg.norm(d)
    col = (rgb * (dw * m)[..., None]).sum(axis=(0, 1))
    col /= col.max()
    return {
        'sol_dir': [round(float(v), 4) for v in d],
        'elevacion_grados': round(math.degrees(math.asin(d[1])), 1),
        'azimut_grados': round(math.degrees(math.atan2(d[2], d[0])), 1),
        'sol_color': [round(float(v), 3) for v in col],
        'irradiancia_sol': round(float((lum * dw * m).sum()), 1) if saturado else 0.0,
        'irradiancia_cielo_horizontal': round(float((lum * np.maximum(Y, 0) * dw).sum()), 2),
        'pix_sol': int(m.sum()),
    }


def anotar_sol(nombre, uso, rgb):
    """Añade el cielo a hdri/soles.json si no está (las entradas existentes no se tocan)."""
    soles = json.load(open(SOLES)) if os.path.exists(SOLES) else {
        '_nota': 'Dirección del sol en el convenio equirectangular de three.js (EquirectangularReflectionMapping, '
                 'sin rotar el fondo): u = atan(z,x)/2π + 0.5, v = asin(y)/π + 0.5. Calculado con el centroide '
                 'de los píxeles más brillantes del HDR de 1k. irradiancia_*: valores relativos para equilibrar '
                 'una DirectionalLight frente al IBL.'}
    if nombre in soles:
        return
    soles[nombre] = {'uso': uso, **estimar_sol(rgb)}
    escribir_atomico(SOLES, json.dumps(soles, indent=2, ensure_ascii=False).encode())
    print(f'  hdri/soles.json: sol de {nombre} a {soles[nombre]["elevacion_grados"]}° de elevación')


def hdri(r, sal):
    id_, nombre = r['id'], r['nombre']
    files = getjson(f'https://api.polyhaven.com/files/{id_}')
    os.makedirs(os.path.join(sal, 'hdri'), exist_ok=True)
    f1k = files['hdri']['1k']['hdr']
    hdr1k = get(f1k['url'], f'{id_}_1k.hdr', f1k.get('md5'))
    open(os.path.join(sal, 'hdri', f'{nombre}_1k.hdr'), 'wb').write(hdr1k)
    rgb = leer_hdr(hdr1k)
    escribir_hdr(reducir(rgb, 512, 256), os.path.join(sal, 'hdri', f'{nombre}_512.hdr'))
    hechos = [f'hdri/{nombre}_1k.hdr', f'hdri/{nombre}_512.hdr']
    if r.get('opciones', {}).get('fondo', True):
        tm = files['tonemapped']
        tm = Image.open(io.BytesIO(get(tm['url'], f'{id_}_tonemapped.jpg', tm.get('md5')))).convert('RGB')
        for w, suf in ((4096, '4k'), (2048, '2k')):
            tm.resize((w, w // 2), Image.LANCZOS).save(
                os.path.join(sal, 'hdri', f'{nombre}_fondo_{suf}.jpg'), 'JPEG', quality=82,
                optimize=True, progressive=True)
            hechos.append(f'hdri/{nombre}_fondo_{suf}.jpg')
    return hechos, rgb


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
    return color, normal, arm


def zip_ambientcg(id_):
    z = zipfile.ZipFile(io.BytesIO(get(f'https://ambientcg.com/get?file={id_}_1K-JPG.zip', f'{id_}_1K-JPG.zip')))
    nombres = z.namelist()
    def abrir(clave):
        for n in nombres:
            if n.endswith(f'_{clave}.jpg'):
                return Image.open(io.BytesIO(z.read(n)))
        return None
    return abrir


def arm_ambientcg(abrir):
    r = abrir('Roughness').convert('L')
    ao = abrir('AmbientOcclusion')
    ao = ao.convert('L') if ao else Image.new('L', r.size, 255)
    met = abrir('Metalness')
    met = met.convert('L') if met else Image.new('L', r.size, 0)
    return Image.merge('RGB', (ao, r, met))


def tex_ambientcg(id_):
    abrir = zip_ambientcg(id_)
    return abrir('Color'), abrir('NormalGL'), arm_ambientcg(abrir)


def normal_desde_altura(r, color, normal):
    """Refuerza un mapa de normales casi plano (p. ej. Tiles143 o Travertine009 de ambientCG).

    r['normal_desde_altura'] = {'fuente': 'altura' | 'color', 'relieve': σ}: deriva una normal
    (convenio OpenGL, Y+) del mapa de altura del recurso o, si no trae altura útil, del detalle fino
    de la luminancia del color (paso alto); la escala para que la desviación típica de XY sea σ y la
    combina con la normal original (mezcla «whiteout») para no perder su detalle.
    """
    op = r.get('normal_desde_altura')
    if not op:
        return normal
    from PIL import ImageFilter
    tam = normal.size
    if op.get('fuente') == 'altura':
        if r['fuente'] != 'ambientcg':
            raise SystemExit('normal_desde_altura con fuente «altura» solo está hecho para ambientCG')
        h = zip_ambientcg(r['id'])('Displacement').convert('L').resize(tam, Image.LANCZOS)
        h = np.asarray(h).astype(np.float32) / 255
    else:
        lum = color.convert('L').resize(tam, Image.LANCZOS)
        fondo = lum.filter(ImageFilter.GaussianBlur(8))
        h = (np.asarray(lum).astype(np.float32) - np.asarray(fondo).astype(np.float32)) / 255
    dx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / 2
    dy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / 2   # filas hacia abajo; en OpenGL, V crece hacia arriba
    k = float(op['relieve']) / max(1e-6, float(np.sqrt((dx.std() ** 2 + dy.std() ** 2) / 2)))
    n1 = np.stack([-k * dx, k * dy, np.ones_like(h)], -1)
    n1 /= np.linalg.norm(n1, axis=-1, keepdims=True)
    n2 = np.asarray(normal.convert('RGB')).astype(np.float32) / 255 * 2 - 1
    n = np.concatenate([n1[..., :2] + n2[..., :2], (n1[..., 2] * n2[..., 2])[..., None]], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return Image.fromarray(np.clip(np.round((n * 0.5 + 0.5) * 255), 0, 255).astype(np.uint8), 'RGB')


def textura(r, sal):
    carpeta = os.path.join(sal, 'texturas', r['nombre'])
    os.makedirs(carpeta, exist_ok=True)
    color, normal, arm = (tex_polyhaven if r['fuente'] == 'polyhaven' else tex_ambientcg)(r['id'])
    normal = normal_desde_altura(r, color, normal)
    for tam in (1024, 512):
        guardar_tex(carpeta, 'color', color, 'color', tam)
        guardar_tex(carpeta, 'normal', normal, 'normal', tam)
        guardar_tex(carpeta, 'arm', arm, 'arm', tam)
    return [f'texturas/{r["nombre"]}/{m}_{s}.{"webp" if m == "color" else "jpg"}'
            for s in ('1k', '512') for m in ('color', 'normal', 'arm')]


# ---------- atlas (hojas y follaje con transparencia) ----------
def sangrar(color, opacidad):
    """Extiende el color de las hojas bajo lo transparente (empuje y tirón por pirámide): sin esto, el
    filtrado y los mipmaps mezclan el fondo con el borde y la silueta sale oscura o con halo."""
    c = np.asarray(color.convert('RGB'), np.float64)
    a = np.asarray(opacidad, np.float64) / 255.0
    w = (a > 0.5).astype(np.float64)
    niveles = [(c * w[..., None], w)]
    while min(niveles[-1][1].shape) > 1:
        cw, ww = niveles[-1]
        h2, w2 = ww.shape[0] // 2, ww.shape[1] // 2
        niveles.append((cw[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2, 3).sum(axis=(1, 3)),
                        ww[:h2 * 2, :w2 * 2].reshape(h2, 2, w2, 2).sum(axis=(1, 3))))
    cw, ww = niveles[-1]
    media = (c * w[..., None]).sum(axis=(0, 1)) / max(w.sum(), 1.0)
    col = np.where(ww[..., None] > 0, cw / np.maximum(ww, 1e-9)[..., None], media)
    for cw, ww in reversed(niveles[:-1]):
        sube = np.repeat(np.repeat(col, 2, axis=0), 2, axis=1)
        sube = np.pad(sube, ((0, max(0, ww.shape[0] - sube.shape[0])), (0, max(0, ww.shape[1] - sube.shape[1])), (0, 0)),
                      mode='edge')[:ww.shape[0], :ww.shape[1]]
        col = np.where(ww[..., None] > 0, cw / np.maximum(ww, 1e-9)[..., None], sube)
    out = np.where(w[..., None] > 0, c, col)
    return Image.fromarray(np.clip(np.rint(out), 0, 255).astype(np.uint8), 'RGB')


def atlas(r, sal):
    abrir = zip_ambientcg(r['id'])
    color, opacidad = abrir('Color'), abrir('Opacity')
    if color is None or opacidad is None:
        raise Rechazo(f'«{r["id"]}» no trae mapa de opacidad: no es un atlas con transparencia')
    opacidad = opacidad.convert('L')
    color = sangrar(color, opacidad)
    normal = abrir('NormalGL')
    arm = arm_ambientcg(abrir) if abrir('Roughness') else None
    carpeta = os.path.join(sal, 'atlas', r['nombre'])
    os.makedirs(carpeta, exist_ok=True)
    w, h = color.size
    hechos = []
    for lado, suf in ((1024, '1k'), (512, '512')):
        esc = lado / max(w, h)
        tam = (max(1, round(w * esc)), max(1, round(h * esc)))
        rgba = Image.merge('RGBA', (*color.resize(tam, Image.LANCZOS).split(), opacidad.resize(tam, Image.LANCZOS)))
        rgba.save(os.path.join(carpeta, f'color_{suf}.webp'), 'WEBP', quality=84, method=6, exact=True,
                  alpha_quality=100)
        hechos.append(f'atlas/{r["nombre"]}/color_{suf}.webp')
        for modo, img, calidad in (('normal', normal, 86), ('arm', arm, 80)):
            if img is None:
                continue
            img.resize(tam, Image.LANCZOS).convert('RGB').save(
                os.path.join(carpeta, f'{modo}_{suf}.jpg'), 'JPEG', quality=calidad, subsampling=0,
                optimize=True, progressive=True)
            hechos.append(f'atlas/{r["nombre"]}/{modo}_{suf}.jpg')
    return hechos


# ---------- modelos (Poly Haven → un .glb para web) ----------
def gltf_transform(*args, cwd):
    npx = 'npx.cmd' if os.name == 'nt' else 'npx'  # en Windows, npx es un .cmd
    p = subprocess.run([npx, '--yes', GLTF_TRANSFORM, *args], cwd=cwd, capture_output=True, text=True,
                       timeout=1200)
    if p.returncode != 0:
        raise RuntimeError(f'gltf-transform {args[0]} ha fallado:\n{p.stdout[-3000:]}\n{p.stderr[-3000:]}')
    return p.stdout


def args_optimizar(entrada, salida, op):
    a = ['optimize', entrada, salida, '--compress', 'meshopt', '--texture-compress', 'webp',
         '--texture-size', str(op['textura_max']),
         '--join-named', 'false']  # no fusiona piezas con nombre: los conjuntos (mesa y sillas…) se pueden separar
    if op.get('simplificar'):
        a += ['--simplify-ratio', str(op['simplificar']), '--simplify-error', '0.01']
    return a


def inspeccionar(glb, cwd):
    """Triángulos, caja (m), mallas y texturas del .glb según `gltf-transform inspect`."""
    tablas, cab = {}, None
    for linea in gltf_transform('inspect', glb, '--format', 'csv', cwd=cwd).splitlines():
        if linea.startswith('#,'):
            cab = next(csv.reader([linea]))
            tablas[cab[2] if len(cab) > 2 else cab[1]] = []
        elif cab and linea.strip() and linea[0].isdigit():
            tablas[cab[2] if len(cab) > 2 else cab[1]].append(dict(zip(cab, next(csv.reader([linea])))))
        elif not linea.strip():
            cab = None
    num = lambda s: float(str(s).replace(',', '') or 0)
    escena = tablas.get('rootName', [{}])[0]
    caja = [round(num(b) - num(a), 3) for a, b in zip(escena.get('bboxMin', '0,0,0').split(','),
                                                      escena.get('bboxMax', '0,0,0').split(','))]
    mallas = tablas.get('mode', [])
    if any(m.get('mode') != 'TRIANGLES' for m in mallas):
        print('  aviso: hay primitivas que no son triángulos; el recuento es aproximado')
    texturas = tablas.get('uri', [])
    return {
        'triangulos': int(num(escena.get('renderVertexCount', 0)) // 3),
        'caja_m': caja,
        'mallas': [m.get('name', '') for m in mallas][:24],
        'texturas_px': max([int(t.get('resolution', '0x0').split('x')[0]) for t in texturas] or [0]),
    }


def modelo(r, sal, buscar_peso):
    id_, nombre = r['id'], r['nombre']
    g = getjson(f'https://api.polyhaven.com/files/{id_}')['gltf']['1k']['gltf']
    base = f'modelos/{id_}'
    get(g['url'], f'{base}/{id_}_1k.gltf', g.get('md5'))
    for rel, inf in g.get('include', {}).items():
        if not re.fullmatch(r'[A-Za-z0-9_.-]+(/[A-Za-z0-9_.-]+)*', rel) or '..' in rel.split('/'):
            raise Rechazo(f'ruta sospechosa dentro del glTF de «{id_}»: {rel}')
        get(inf['url'], f'{base}/{rel}', inf.get('md5'))
    entrada = os.path.join(CACHE, base, f'{id_}_1k.gltf')
    op = r.setdefault('opciones', {})
    op.setdefault('textura_max', 1024)
    peso_max = op.get('peso_max_kb', PESO_MAX_GLB_KB)
    intentos = [dict(op)]
    if buscar_peso:  # si pesa demasiado: texturas a 512 y, si aún no basta, simplificar la malla
        if op['textura_max'] > 512:
            intentos.append({**op, 'textura_max': 512})
        if not op.get('simplificar'):
            intentos.append({**op, 'textura_max': min(op['textura_max'], 512), 'simplificar': 0.5})
    carpeta = os.path.join(sal, 'modelos', nombre)
    os.makedirs(carpeta, exist_ok=True)
    glb = os.path.join(carpeta, f'{nombre}.glb')
    for prueba in intentos:
        gltf_transform(*args_optimizar(entrada, glb, prueba), cwd=sal)
        kb = os.path.getsize(glb) / 1024
        print(f'  {nombre}.glb: {kb:.0f} KB con texturas de {prueba["textura_max"]} px'
              + (f' y simplificado a {prueba["simplificar"]}' if prueba.get('simplificar') else ''))
        if kb <= peso_max:
            break
    else:
        if buscar_peso:
            raise Rechazo(f'«{id_}» no baja de {peso_max} KB ({kb:.0f} KB) con calidad digna: descartado '
                          '(o prueba con --peso-max / --simplificar si de verdad hace falta)')
        print(f'  aviso: {nombre}.glb pesa {kb:.0f} KB (más de {peso_max} KB)')
    r['opciones'] = {k: v for k, v in prueba.items() if v is not None}
    r.update(inspeccionar(glb, sal))
    return [f'modelos/{nombre}/{nombre}.glb']


# ---------- registro y créditos ----------
def escribir_atomico(ruta, datos):
    os.makedirs(os.path.dirname(ruta), exist_ok=True)
    if os.path.exists(ruta) and open(ruta, 'rb').read() == datos:
        return False
    fd, tmp = tempfile.mkstemp(dir=os.path.dirname(ruta), prefix='.parcial-')
    with os.fdopen(fd, 'wb') as f:
        f.write(datos)
    os.chmod(tmp, 0o644)
    os.replace(tmp, ruta)
    return True


def leer_registro():
    if not os.path.exists(REGISTRO):
        return {'_nota': NOTA_REGISTRO, 'recursos': []}
    return json.load(open(REGISTRO, encoding='utf-8'))


NOTA_REGISTRO = ('Registro de los recursos 3D de assets/3d/ (todos CC0). Lo mantiene tools/recursos3d.py: '
                 'para añadir uno, python3 tools/recursos3d.py --anadir <tipo> <nombre> <fuente> <id> "<uso>". '
                 'No lo edites a mano. CREDITOS.md se genera desde aquí. Rutas relativas a assets/3d/; '
                 'tamano_m: lado real que cubre una textura; caja_m: medidas del modelo (x, y = alto, z).')


def guardar_registro(reg):
    reg['_nota'] = NOTA_REGISTRO
    reg['recursos'] = ordenar(reg['recursos'])
    texto = json.dumps(reg, indent=2, ensure_ascii=False) + '\n'
    escribir_atomico(REGISTRO, texto.encode())


def ordenar(recursos):
    return sorted(recursos, key=lambda r: TIPOS.index(r['tipo']))  # estable: respeta el orden de alta


def texto_creditos(reg):
    recursos = ordenar(reg['recursos'])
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
        'La licencia de cada recurso se comprobó en su ficha antes de descargarlo: la fecha y la prueba',
        'están en `recursos.json`, junto con los archivos, los pesos y el tamaño real.',
        '',
        '| Tipo | Archivo(s) | Recurso original | Autoría | Origen | Uso |',
        '|---|---|---|---|---|---|',
    ]
    for r in recursos:
        ruta = f'`hdri/{r["nombre"]}_*`' if r['tipo'] == 'hdri' else f'`{CARPETA[r["tipo"]]}/{r["nombre"]}/`'
        lineas.append(f'| {ETIQUETA[r["tipo"]]} | {ruta} | {r["titulo"]} | {r["autores"]} | {r["url"]} | {r["uso"]} |')
    lineas.append('')
    if any(r['tipo'] == 'modelo' for r in recursos):
        lineas += ['Los modelos se han optimizado para web con glTF Transform (`@gltf-transform/cli`, licencia MIT),',
                   'que solo se usa como herramienta: el resultado conserva la licencia CC0 del original.', '']
    lineas += [
        'Los renders 3D que usan estos recursos son **ilustrativos**: no son obras de Aquareforma.',
        '',
        f'Última descarga: {max((r["descargado"] for r in recursos), default="—")}.',
        '',
    ]
    texto = '\n'.join(lineas)
    # Lo que haya a mano bajo «## Recursos propios» (p. ej. texturas generadas por código) se conserva.
    if os.path.exists(CREDITOS):
        actual = open(CREDITOS, encoding='utf-8').read()
        i = actual.find('\n' + SECCION_PROPIA)
        if i >= 0:
            texto += '\n' + actual[i + 1:]
    return texto


def anotar_archivos(r, hechos):
    r['archivos'] = {p: os.path.getsize(os.path.join(DEST, p)) for p in sorted(hechos)}
    kb = lambda patron: round(sum(b for p, b in r['archivos'].items() if re.search(patron, p)) / 1024)
    if r['tipo'] in ('textura', 'atlas'):
        r['peso_kb'] = {'1k': kb(r'_1k\.'), '512': kb(r'_512\.')}
    elif r['tipo'] == 'hdri':
        r['peso_kb'] = {k: kb(p) for k, p in (('1k', r'_1k\.hdr$'), ('512', r'_512\.hdr$'),
                                              ('fondo_2k', r'_fondo_2k'), ('fondo_4k', r'_fondo_4k'))
                        if any(re.search(p, x) for x in r['archivos'])}
    else:
        r['peso_kb'] = kb(r'\.glb$')
    # orden legible de las claves
    orden = ['tipo', 'nombre', 'fuente', 'id', 'titulo', 'uso', 'autores', 'url', 'licencia', 'descargado',
             'tamano_m', 'opciones', 'triangulos', 'caja_m', 'mallas', 'texturas_px', 'peso_kb', 'archivos']
    copia = dict(r)
    r.clear()
    r.update({k: copia[k] for k in orden if k in copia})
    r.update({k: v for k, v in copia.items() if k not in orden})


def falta(r):
    return not r.get('archivos') or any(not os.path.exists(os.path.join(DEST, p)) for p in r['archivos'])


def procesar(r, buscar_peso=False):
    """Prepara los archivos del recurso en una carpeta temporal y, si todo va bien, los instala."""
    os.makedirs(CACHE, exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='preparando-', dir=CACHE) as sal:
        rgb = None
        if r['tipo'] == 'hdri':
            hechos, rgb = hdri(r, sal)
        elif r['tipo'] == 'textura':
            hechos = textura(r, sal)
        elif r['tipo'] == 'atlas':
            hechos = atlas(r, sal)
        else:
            hechos = modelo(r, sal, buscar_peso)
        for p in hechos:
            os.makedirs(os.path.dirname(os.path.join(DEST, p)), exist_ok=True)
            os.chmod(os.path.join(sal, p), 0o644)
            shutil.move(os.path.join(sal, p), os.path.join(DEST, p))
    if rgb is not None:
        anotar_sol(r['nombre'], r['uso'], rgb)
    anotar_archivos(r, hechos)


@contextlib.contextmanager
def cerrojo():
    f = open(CERROJO, 'a+')
    try:
        inicio = time.time()
        aviso = False
        while True:
            try:
                if fcntl:
                    fcntl.flock(f, fcntl.LOCK_EX | fcntl.LOCK_NB)
                else:
                    f.seek(0)
                    msvcrt.locking(f.fileno(), msvcrt.LK_NBLCK, 1)  # OSError si otro proceso lo tiene
                break
            except OSError as e:
                if fcntl and not isinstance(e, BlockingIOError):
                    raise
                if not aviso:
                    print('Otro agente está usando recursos3d.py: espero a que termine…', flush=True)
                    aviso = True
                if time.time() - inicio > 1800:
                    raise SystemExit(f'El cerrojo {CERROJO} lleva 30 min ocupado: revisa qué proceso lo tiene')
                time.sleep(2)
        yield
    finally:
        f.close()  # cerrar el descriptor libera el cerrojo


def resumen(r):
    p = r.get('peso_kb')
    peso = f'{p} KB' if isinstance(p, int) else ' · '.join(f'{k}: {v} KB' for k, v in (p or {}).items())
    extra = f' · {r["triangulos"]:,} triángulos'.replace(',', '.') if 'triangulos' in r else ''
    return f'{ETIQUETA[r["tipo"]]:8s} {r["nombre"]:40s} {peso}{extra}'


# ---------- órdenes ----------
def completar():
    with cerrojo():
        reg = leer_registro()
        for r in reg['recursos']:
            if falta(r):
                print(f'{ETIQUETA[r["tipo"]]} {r["nombre"]}: falta, lo preparo…', flush=True)
                procesar(r)
                print('  ' + resumen(r))
            elif r['tipo'] == 'hdri' and os.path.exists(os.path.join(DEST, 'hdri', f'{r["nombre"]}_1k.hdr')):
                soles = json.load(open(SOLES)) if os.path.exists(SOLES) else {}
                if r['nombre'] not in soles:
                    anotar_sol(r['nombre'], r['uso'],
                               leer_hdr(open(os.path.join(DEST, 'hdri', f'{r["nombre"]}_1k.hdr'), 'rb').read()))
        guardar_registro(reg)
        cambiado = escribir_atomico(CREDITOS, texto_creditos(reg).encode())
        print(f'{len(reg["recursos"])} recursos al día; CREDITOS.md {"reescrito" if cambiado else "sin cambios"}')
    return 0


def anadir(tipo, nombre, fuente, id_, uso, op):
    tipo, fuente = tipo.lower(), fuente.lower().replace(' ', '')
    if tipo not in TIPOS:
        raise Rechazo(f'tipo «{tipo}» desconocido: {", ".join(TIPOS)}')
    if not re.fullmatch(r'[a-z0-9][a-z0-9_-]{1,63}', nombre):
        raise Rechazo(f'nombre «{nombre}» no válido: minúsculas, números y guiones (p. ej. gresite-mosaico)')
    if not uso.strip():
        raise Rechazo('falta el uso: una frase que diga para qué sirve')
    if fuente not in FUENTES:
        comprobar(tipo, fuente, id_)  # lanza el rechazo con la explicación
    with cerrojo():
        reg = leer_registro()
        for r in reg['recursos']:
            if r['nombre'] == nombre and r['tipo'] == tipo:
                if (r['fuente'], r['id'].lower()) != (fuente, id_.lower()):
                    raise Rechazo(f'ya hay {ARTICULO[tipo]} «{nombre}» ({r["fuente"]} {r["id"]}): elige otro nombre')
                print(f'{nombre} ya está registrado.')
                if falta(r):
                    procesar(r)
                    guardar_registro(reg)
                escribir_atomico(CREDITOS, texto_creditos(reg).encode())
                print(resumen(r))
                return 0
            if (r['tipo'], r['fuente'], r['id'].lower()) == (tipo, fuente, id_.lower()):
                raise Rechazo(f'{fuente} {id_} ya está registrado como «{r["nombre"]}»')
        if tipo == 'hdri' and os.path.exists(os.path.join(DEST, 'hdri', f'{nombre}_1k.hdr')):
            raise Rechazo(f'ya existe hdri/{nombre}_1k.hdr sin registrar: bórralo o elige otro nombre')
        if tipo != 'hdri' and os.path.exists(os.path.join(DEST, CARPETA[tipo], nombre)):
            raise Rechazo(f'ya existe {CARPETA[tipo]}/{nombre}/ sin registrar: bórrala o elige otro nombre')
        print(f'Compruebo la licencia de {fuente} {id_}…', flush=True)
        id_, datos, extra = comprobar(tipo, fuente, id_)
        print(f'  {datos["licencia"]["prueba"]}')
        r = {'tipo': tipo, 'nombre': nombre, 'fuente': fuente, 'id': id_, **datos, 'uso': uso.strip(),
             'descargado': datetime.date.today().isoformat(), **extra}
        if op.get('tamano'):
            if tipo not in ('textura', 'atlas'):
                raise Rechazo('--tamano solo vale para texturas y atlas')
            r['tamano_m'] = op['tamano']
        if tipo == 'hdri':
            r['opciones'] = {'fondo': not op.get('sin_fondo')}
        if tipo == 'modelo':
            r['opciones'] = {'textura_max': op.get('textura_max', 1024)}
            if op.get('simplificar'):
                r['opciones']['simplificar'] = op['simplificar']
            if op.get('peso_max'):
                r['opciones']['peso_max_kb'] = op['peso_max']
        print(f'Preparo {tipo} {nombre}…', flush=True)
        procesar(r, buscar_peso=True)
        if tipo in ('textura', 'atlas') and r['peso_kb']['1k'] > PESO_OBJETIVO_TEXTURA_KB:
            print(f'  aviso: a 1k pesa {r["peso_kb"]["1k"]} KB (objetivo ≲ {PESO_OBJETIVO_TEXTURA_KB} KB): '
                  'en móvil usa la variante _512')
        reg['recursos'].append(r)
        guardar_registro(reg)
        escribir_atomico(CREDITOS, texto_creditos(reg).encode())
        print('Hecho: ' + resumen(r))
        print('Registrado en assets/3d/recursos.json y CREDITOS.md (súbelos junto con los archivos).')
    return 0


def quitar(nombre, tipo=None):
    """Borra los archivos de un recurso registrado (solo los apuntados en recursos.json) y su entrada."""
    with cerrojo():
        reg = leer_registro()
        cand = [r for r in reg['recursos'] if r['nombre'] == nombre and (tipo is None or r['tipo'] == tipo)]
        if not cand:
            raise Rechazo(f'no hay ningún recurso «{nombre}» registrado (mira --lista)')
        if len(cand) > 1:
            raise Rechazo(f'hay varios recursos «{nombre}»: di también el tipo (--quitar {nombre} <tipo>)')
        r = cand[0]
        base = os.path.realpath(DEST) + os.sep
        for p in r.get('archivos', {}):
            ruta = os.path.realpath(os.path.join(DEST, p))
            if ruta.startswith(base) and os.path.isfile(ruta):
                os.remove(ruta)
        if r['tipo'] == 'hdri':
            soles = json.load(open(SOLES)) if os.path.exists(SOLES) else {}
            if soles.pop(nombre, None) is not None:
                escribir_atomico(SOLES, json.dumps(soles, indent=2, ensure_ascii=False).encode())
        else:
            with contextlib.suppress(OSError):
                os.rmdir(os.path.join(DEST, CARPETA[r['tipo']], nombre))  # solo si ha quedado vacía
        reg['recursos'].remove(r)
        guardar_registro(reg)
        escribir_atomico(CREDITOS, texto_creditos(reg).encode())
        n = len(r.get('archivos', {}))
        print(f'Quitado: {ETIQUETA[r["tipo"]]} {nombre} ({n} archivo{"s" if n != 1 else ""} '
              f'borrado{"s" if n != 1 else ""}); recursos.json y CREDITOS.md al día.')
    return 0


def listar():
    reg = leer_registro()
    for r in ordenar(reg['recursos']):
        print(resumen(r))
        print(f'{"":9s}{r["uso"]}')
    return 0


def leer_opciones(resto):
    op, i = {}, 0
    tipos = {'tamano': float, 'textura-max': int, 'simplificar': float, 'peso-max': int}
    while i < len(resto):
        a = resto[i]
        if a == '--sin-fondo':
            op['sin_fondo'] = True
        elif a.startswith('--') and a[2:].split('=')[0] in tipos:
            clave, _, valor = a[2:].partition('=')
            if not valor:
                i += 1
                valor = resto[i] if i < len(resto) else ''
            try:
                op[clave.replace('-', '_')] = tipos[clave](valor)
            except ValueError:
                raise Rechazo(f'valor no válido para --{clave}: «{valor}»')
        else:
            raise Rechazo(f'opción desconocida: {a}')
        i += 1
    if 'simplificar' in op and not 0 < op['simplificar'] <= 1:
        raise Rechazo('--simplificar va de 0 a 1 (fracción de vértices que se conserva)')
    if 'textura_max' in op and op['textura_max'] not in (256, 512, 1024, 2048):
        raise Rechazo('--textura-max: 256, 512, 1024 o 2048')
    return op


def main(argv):
    try:
        if not argv:
            return completar()
        if argv[0] in ('-h', '--help', '--ayuda'):
            print(__doc__)
            return 0
        if argv[0] == '--lista':
            return listar()
        if argv[0] == '--anadir':
            if len(argv) < 6:
                raise Rechazo('uso: --anadir <tipo> <nombre> <fuente> <id> "<uso>" [opciones]')
            return anadir(*argv[1:6], leer_opciones(argv[6:]))
        if argv[0] == '--quitar':
            if len(argv) not in (2, 3) or (len(argv) == 3 and argv[2] not in TIPOS):
                raise Rechazo(f'uso: --quitar <nombre> [{"|".join(TIPOS)}]')
            return quitar(*argv[1:3])
        raise Rechazo(f'orden desconocida: {argv[0]} (mira --ayuda)')
    except Rechazo as e:
        prefijo = {'--anadir': 'No se añade', '--quitar': 'No se quita'}.get(argv[0] if argv else '', 'Error')
        print(f'{prefijo}: {e}', file=sys.stderr)
        return 2


if __name__ == '__main__':
    sys.exit(main(sys.argv[1:]))
