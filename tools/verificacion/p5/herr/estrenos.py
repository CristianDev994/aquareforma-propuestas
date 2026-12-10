# estrenos.py — lo que se estrena en cada paso de una pasada de secuencia.mjs con guiones/estrenos.json (ronda 6):
# los programas nuevos tras el primer paso (con lo que cambia su clave frente al más parecido de los que ya había) y
# las subidas a la GPU (texImage2D con datos, texSubImage2D, mipmaps...). Lo que salga en plena bajada es un tirón
# con la GPU de verdad: un programa compilado al vuelo o una textura subida en el fotograma que la pinta.
# Uso: python3 estrenos.py <carpeta>/report-<ancho>.json
import json, sys, collections
r = json.load(open(sys.argv[1]))
fin = [s for s in r['states'] if s['name'] == 'fin'][0]['pre']
base, nuevos, tex = fin.get('base', []), fin.get('nuevos', []), fin.get('tex', [])
print('programas al empezar:', len(base), ' nuevos:', len(nuevos), ' total al final:', fin.get('total'))
vistos = [(n, k) for n, k in base]
for est, paso, nombre, clave in nuevos:
    partes = clave.split(',')
    # el más parecido de los anteriores con el mismo sombreador (o el mismo nombre de material)
    mejor, dmin = None, 1e9
    for n, k in vistos:
        kp = k.split(',')
        if len(kp) != len(partes) or (kp[0] != partes[0] and n != nombre): continue
        d = sum(1 for a, b in zip(kp, partes) if a != b)
        if d < dmin: dmin, mejor = d, kp
    dif = [(i, a, b) for i, (a, b) in enumerate(zip(mejor, partes)) if a != b] if mejor else []
    print(f'  {est:12s} paso {paso:4d}  {partes[0]:10s} {nombre!r:24s} difiere en {len(dif) if mejor else "—"}: {dif[:6]}')
    vistos.append((nombre, clave))
# subidas: las reservas (texStorage2D) y los destinos vacíos (texImage2D sin datos) no copian nada
SUBE = ('texSubImage2D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap', 'copyTexSubImage2D')
subidas = [t for t in tex if t[2] in SUBE or (t[2] == 'texImage2D' and not t[3].endswith('vacia'))]
print('llamadas de textura apuntadas:', len(tex), ' subidas:', len(subidas))
por = collections.Counter(t[0] for t in subidas)
print('subidas por estado:', dict(por))
for est, paso, f, d in subidas:
    print(f'  {est:12s} paso {paso:4d}  {f:22s} {d}')
reservas = [t for t in tex if t not in subidas]
if reservas:
    print('reservas y destinos (sin copia de datos):', len(reservas))
    for est, paso, f, d in reservas[:40]:
        print(f'  {est:12s} paso {paso:4d}  {f:22s} {d}')
