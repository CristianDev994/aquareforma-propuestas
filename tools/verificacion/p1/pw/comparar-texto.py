# Compara dos salidas de texto.mjs (la propuesta actual y la v1): texto visible por frases, atributos
# accesibles, enlaces, roles, elementos ocultos, objetivos táctiles pequeños, orden de tabulación y SEO.
# Uso: python3 comparar-texto.py <texto-actual.json> <texto-v1.json>
# Lo esperado: 0 líneas de diferencia en todo (el 3D no cambia el contenido de la v1).
import json, difflib, re, sys

if len(sys.argv) != 3:
    sys.exit('uso: python3 comparar-texto.py <texto-actual.json> <texto-v1.json>')
a = json.load(open(sys.argv[1])); v = json.load(open(sys.argv[2]))

def frases(t):
    return [s.strip() for s in re.split(r'(?<=[.!?»:])\s+', t) if s.strip()]

def dif(nombre, viejo, nuevo, tope=40):
    d = list(difflib.unified_diff(viejo, nuevo, lineterm='', n=0))
    print(f'{nombre}: {len(d)} líneas de diferencia')
    for linea in d[:tope]:
        print('  ' + linea)

dif('TEXTO', frases(v['texto']), frases(a['texto']), 80)
dif('ATRIBUTOS', sorted(v['attrs']), sorted(a['attrs']))
for k in ['enlaces', 'roles', 'ocultos']:
    dif(k.upper(), v[k], a[k])
dif('TABULACIÓN', [t.get('id') for t in v['tabulacion']], [t.get('id') for t in a['tabulacion']])
# Los button.mosaico__item salen «sin anillo» en las dos: es un falso positivo, su anillo va en ::after
# (01-bajo-el-agua/css/styles.css, .mosaico__item:focus-visible::after) y aquí solo se mira outline y box-shadow.
print('sin anillo de foco (v1):', [t['id'] for t in v['tabulacion'] if t.get('anillo') == 'NINGUNO'][:8])
print('sin anillo de foco (actual):', [t['id'] for t in a['tabulacion'] if t.get('anillo') == 'NINGUNO'][:8])
print('objetivos pequeños v1:', v['pequenos'])
print('objetivos pequeños actual:', a['pequenos'])
for k in ['h1', 'titulo', 'robots', 'nav', 'ld', 'og', 'errores']:
    print(f'{k}: v1 {v.get(k)!r} · actual {a.get(k)!r}')
