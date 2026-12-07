# Resume los report.json de <prefijo>1..3 (eval/peso.js, uno por nivel) en filas para el diario: llamadas y
# triángulos por estado, texturas, programas, peso descargado por tipo, modelos, cielo, póster y JS en gzip.
# Uso: python3 tabla-peso.py [carpeta] [prefijo]   (por defecto /tmp/aqf-bloc/p05/verif y m, como qa/coste.sh)
import json, os, gzip, sys
O = (sys.argv[1] if len(sys.argv) > 1 else '/tmp/aqf-bloc/p05/verif').rstrip('/') + '/'
pref = sys.argv[2] if len(sys.argv) > 2 else 'm'
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../../..'))
def kmil(n): return f"{n/1e6:.2f} M".replace('.', ',') if n >= 1e6 else f"{round(n/1000)} k"
js_gz = {}
for n in (3, 2, 1):
    f = O + f'{pref}{n}/report.json'
    if not os.path.exists(f): print('falta', f); continue
    d = json.load(open(f))
    print(f'## nivel pedido {n}  consola={len(d["console"])} excepciones={len(d["exceptions"])} fallidas={len(d["failedRequests"])} http={len(d["httpErrors"])}')
    for w in ('1440', '390'):
        vp = d['viewports'].get(w)
        if not vp: continue
        r = vp['evalResult']
        if isinstance(r, str): r = json.loads(r)
        fila = [f"{w} n{r['nivel']} dpr{r['dpr']}{' móvil' if r['movil'] else ''}{' briznas' if r['briznas'] else ''}"]
        for k in ('portada', 'obra', 'mar', 'arriba'):
            v = r[k]; fila.append(f"{k} {v['llamadas']}/{kmil(v['triangulos'])}")
        fila.append(f"tex {r['portada']['texturas']}→{r['arriba']['texturas']} prog {r['portada']['programas']}→{r['arriba']['programas']}")
        print(' | '.join(fila))
        for k in ('pesoPortada', 'pesoObra'):
            print('    ', k, {c: (v['n'], v['kb']) for c, v in r[k].items()})
        print('     modelos', r['pesoObra'].get('modelos', {}).get('lista'))
        print('     cielo', r['pesoObra'].get('cielo', {}).get('lista'), 'poster', r.get('posterUsado'))
        # JS: peso gzip de lo que se cargó (archivos locales)
        tot = 0
        for u in r['pesoPortada']['js']['lista']:
            p = R + u
            if os.path.exists(p): tot += len(gzip.compress(open(p, 'rb').read(), 9))
        print('     js gzip (KB)', round(tot / 1024), 'ficheros', len(r['pesoPortada']['js']['lista']))
