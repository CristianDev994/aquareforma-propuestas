# comparar-sim.py <report-actual.json> <report-v1.json> [ancho]
# Compara lo que devolvió eval/sim.js (el simulador y el Gantt recorridos estado a estado) en la propuesta actual
# (8000) y en la v1 (8001): lee viewports[ancho].evalResult de los dos report.json de qa-shot. Lo esperado es
# «0 distintos». Sale con código 1 si hay diferencias o falta algo.
import json
import sys

if len(sys.argv) < 3:
    sys.exit(__doc__ or 'uso: comparar-sim.py <report-actual.json> <report-v1.json> [ancho]')
ancho = sys.argv[3] if len(sys.argv) > 3 else '1440'


def leer(ruta):
    try:
        with open(ruta, encoding='utf-8') as f:
            return json.load(f)['viewports'][ancho]['evalResult']
    except (OSError, KeyError, ValueError) as e:
        sys.exit(f'No se puede leer evalResult de {ruta} ({ancho}): {e!r}')


def plano(o, pre=''):
    if isinstance(o, dict):
        for k, v in o.items():
            yield from plano(v, f'{pre}/{k}')
    else:
        yield pre, o


a, b = dict(plano(leer(sys.argv[1]))), dict(plano(leer(sys.argv[2])))
dif = [k for k in sorted(set(a) | set(b)) if a.get(k) != b.get(k)]
print(f'{len(a)} valores en la actual, {len(b)} en la v1: {len(dif)} distintos')
for k in dif[:40]:
    print(f'  {k}\n    actual: {str(a.get(k))[:200]}\n    v1:     {str(b.get(k))[:200]}')
sys.exit(1 if dif or not a else 0)
