# Resume las salidas de peso.mjs: python3 resumen-peso.py [carpeta]  (por defecto /tmp/aqf-bloc/p01/revision/peso)
import json, glob, os, sys
D = (sys.argv[1].rstrip('/') if len(sys.argv) > 1 else '/tmp/aqf-bloc/p01/revision/peso') + '/'
for f in sorted(glob.glob(D+'*.json')):
    try: d=json.load(open(f))
    except Exception as e:
        print(os.path.basename(f), 'ERR', open(f).read()[:200]); continue
    est=d.get('estado') or {}
    lcp=d['lcp'][-1] if d.get('lcp') else None
    cats={k:(v['n'],v['kb'],v['gzkb']) for k,v in d['porCategoria'].items()}
    tres=[x for x in d['lista'] if x['c'].startswith('3d')]
    print(f"{os.path.basename(f):24s} total {d['totalKB']:8.1f} KB  fcp {d['fcp']} lcp {lcp and lcp['t']} ({lcp and lcp['el']}) load {d['load']} 3d@{d['primer3dMs']} nivel {est.get('nivel')} n3 {d['n3']}")
    print('     ', cats)
    if tres: print('      3d:', [(x['url'][-48:], x['kb'], x['gzkb']) for x in tres][:12])
    fallos=[x for x in d['lista'] if x.get('fallo') or (x.get('estado') or 200)>=400]
    if fallos: print('      FALLOS', fallos[:5])
