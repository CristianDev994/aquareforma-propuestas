# Tabla de coste del diario (llamadas / triángulos por estado, texturas y programas) a partir de los report.json
# de <prefijo>1..3 (eval/peso.js, uno por nivel). Avisa si hubo errores de consola o peticiones fallidas.
# Uso: python3 tabla-coste.py [carpeta] [prefijo]   (por defecto /tmp/aqf-bloc/p05/verif y m, como qa/coste.sh)
import json, os, sys
O = (sys.argv[1] if len(sys.argv) > 1 else '/tmp/aqf-bloc/p05/verif').rstrip('/') + '/'
pref = sys.argv[2] if len(sys.argv) > 2 else 'm'
def k(n): return (f"{n/1e6:.2f} M" if n >= 1e6 else f"{round(n/1000)} k").replace('.', ',')
filas = ['| Nivel · ancho | Portada | Obra (fase 3,5) | Desde el mar | Desde arriba | Texturas | Programas |', '|---|---|---|---|---|---|---|']
for w in ('1440', '390'):
    for n in (3, 2, 1):
        f = O + f'{pref}{n}/report.json'
        if not os.path.exists(f): filas.append(f'| falta {f} |'); continue
        d = json.load(open(f))
        err = len(d['console']) + len(d['exceptions']) + len(d['failedRequests']) + len(d['httpErrors'])
        r = d['viewports'][w]['evalResult']
        if isinstance(r, str): r = json.loads(r)
        et = f"{r['nivel']} · {w}" + (' (briznas)' if r['briznas'] else '') + (' (móvil)' if r['movil'] else '')
        c = [f"{r[s]['llamadas']} / {k(r[s]['triangulos'])}" for s in ('portada', 'obra', 'mar', 'arriba')]
        filas.append(f"| {et} | " + ' | '.join(c) + f" | {r['portada']['texturas']} → {r['arriba']['texturas']} | {r['portada']['programas']} → {r['arriba']['programas']} |" + (f' ERRORES {err}' if err else ''))
print('\n'.join(filas))
