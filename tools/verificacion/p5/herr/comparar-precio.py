# Compara caso a caso lo que devuelve eval/precio.js en la v1 (8001) y en la propuesta (8000): rango, m², m³,
# plazo, anuncio, enlaces de WhatsApp y correo, precio de los extras, extras marcados y configuración.
# Uso: python3 comparar-precio.py <report.json de la v1> <report.json de la propuesta>
# Lo esperado: «iguales N de N» en cada ancho y ninguna diferencia. Sale con 1 si hay alguna.
import json, sys
def casos(f):
    d = json.load(open(f))
    errores = len(d.get('console', [])) + len(d.get('exceptions', [])) + len(d.get('failedRequests', [])) + len(d.get('httpErrors', []))
    out = {}
    for w, vp in d['viewports'].items():
        r = vp.get('evalResult')
        out[w] = json.loads(r) if isinstance(r, str) else r
    return out, errores
v1, e1 = casos(sys.argv[1])
v2, e2 = casos(sys.argv[2])
mal = 0
for w in sorted(set(v1) | set(v2), key=int):
    a, b = v1.get(w) or [], v2.get(w) or []
    iguales = sum(1 for x, y in zip(a, b) if x == y)
    print(f'{w}: iguales {iguales} de {max(len(a), len(b))}')
    for x, y in zip(a, b):
        if x != y:
            mal = 1
            print('  caso', json.dumps(x.get('caso'), ensure_ascii=False))
            for k in sorted(set(x) | set(y)):
                if x.get(k) != y.get(k): print('    ', k, '| v1:', json.dumps(x.get(k), ensure_ascii=False)[:200], '| propuesta:', json.dumps(y.get(k), ensure_ascii=False)[:200])
    if len(a) != len(b): mal = 1; print('  distinto número de casos', len(a), len(b))
print('errores de consola, excepciones y peticiones fallidas: v1', e1, '· propuesta', e2)
sys.exit(1 if mal or e2 else 0)
