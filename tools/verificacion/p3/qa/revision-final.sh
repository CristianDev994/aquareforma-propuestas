#!/usr/bin/env bash
# revision-final.sh — la revisión de cierre de la etapa 4 de la P3 (docs/analisis-3d/progreso-03.md, «Revisión final
# de la etapa 4»), en un solo lote: enlaces, QA de la página con 8 capturas (normal y con movimiento reducido), sin
# WebGL, teclado, objetivos táctiles, las 9 fichas, 6 momentos de la obra, terminado, niveles 1 y 2, coste por
# fotograma, anillo de foco, file:// y el simulador y el Gantt contra la v1 (8001).
# Uso: tools/verificacion/p3/qa/revision-final.sh > /tmp/aqf-bloc/p03/revision-final.log 2>&1
# Salida en $B (por defecto /tmp/aqf-bloc/p03/final4). Unas 40 capturas: más de 1 h con SwiftShader.
# Si se corta, al relanzarlo se salta lo que ya tiene report.json; para repetirlo todo, B=/tmp/aqf-bloc/p03/otra.
# Junta en un lote lo que en la etapa 4 iba en tres (lote.sh, lote2.sh y lote5.sh): teclado.js → teclado2.js,
# coste2.js → coste3.js y foco.js → foco2.js, que son las versiones que valieron.
B=${B:-/tmp/aqf-bloc/p03/final4}
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/comun.sh"
curl -s -o /dev/null http://127.0.0.1:8001/ || echo "AVISO: la v1 no responde en el 8001 (LEEME, «Antes de empezar»): la comparación del simulador fallará"

echo "== enlaces"; node tools/linkcheck.mjs http://127.0.0.1:8000/ 03-del-plano-a-tu-casa/ 2>&1 | tail -n 15
# Página entera: consola, peticiones, objetivos táctiles y 8 capturas de arriba abajo
uno pagina "" --widths=1440,390 --shots=8 --wait=6000
uno pagina-rm "" --widths=1440,390 --shots=8 --wait=4000 --reduced-motion
uno rm-terminado "&modo=terminado" --widths=1440,390 --reduced-motion $E
uno sin-webgl "&nivel=0&modo=terminado" --widths=1440,390 $E
# Contratos, teclado, objetivos táctiles y anillo de foco (eval result en el registro y en report.json)
uno contratos "&calidad=alta&t=8&modo=terminado" --widths=1440,390 --no-scroll --wait=1500 --eval-file=$EV/contratos.js
uno contratos-rm "&modo=terminado" --widths=1440,390 --reduced-motion --no-scroll --wait=1500 --eval-file=$EV/contratos.js
uno contratos-sin "&nivel=0&modo=terminado" --widths=1440,390 --no-scroll --wait=1500 --eval-file=$EV/contratos.js
uno teclado "&calidad=alta&t=8&modo=terminado" --widths=1440,390 --no-scroll --wait=1500 --eval-file=$EV/teclado2.js
uno teclado-sin "&nivel=0&modo=terminado" --widths=1440 --no-scroll --wait=1500 --eval-file=$EV/teclado2.js
uno pequenos "&calidad=alta&t=8" --widths=390,1440 --no-scroll --wait=1500 --eval-file=$EV/pequenos.js
uno foco "&calidad=alta&t=8&modo=terminado" --widths=1440,390 --no-scroll --wait=1500 --eval-file=$EV/foco2.js
# Fichas y obra (para mirarlas: python3 tools/verificacion/p3/herr/hoja.py ...)
for f in cocina bano suelos fachada terraza instalaciones pladur piscina jardin; do uno "ficha-$f" "&calidad=alta&t=8&etapa=1&ficha=$f" --widths=1440 $E; done
for f in bano piscina; do uno "ficha390-$f" "&calidad=alta&t=8&etapa=1&ficha=$f" --widths=390 $E; done
for e in 0.07 0.2 0.27 0.465 0.63 0.84; do uno "etapa-$e" "&calidad=alta&t=8&etapa=$e" --widths=1440 $E; done
uno etapa390-0.465 "&calidad=alta&t=8&etapa=0.465" --widths=390 $E
uno terminado "&calidad=alta&t=8&modo=terminado" --widths=1440,390 $E
uno nivel1 "&nivel=1&t=8&modo=terminado" --widths=1440 $E
uno nivel2 "&nivel=2&t=8&modo=terminado" --widths=390 $E
# Coste por fotograma (necesita &debug): reposo, con el mapa de sombras rehecho y girando
uno coste3-n3 "&calidad=alta&t=8&modo=terminado&debug" --widths=1440 --no-scroll --wait=1500 --eval-file=$EV/coste3.js
uno coste3-obra "&calidad=alta&t=8&etapa=0.45&debug" --widths=1440 --no-scroll --wait=1500 --eval-file=$EV/coste3.js
uno coste3-n2 "&nivel=2&t=8&modo=terminado&debug" --widths=390 --no-scroll --wait=1500 --eval-file=$EV/coste3.js
uno coste3-n1 "&nivel=1&t=8&modo=terminado&debug" --widths=1440 --no-scroll --wait=1500 --eval-file=$EV/coste3.js
# Sin servidor: el alzado SVG
unoUrl file "file:///home/user/aquareforma-propuestas/03-del-plano-a-tu-casa/index.html?limpio" --widths=1440,390 --shots=3 --wait=4000
# Simulador y Gantt: la actual (8000) frente a la v1 (8001), sin 3D
unoUrl sim-8000 "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&nivel=0" --widths=1440 --no-scroll --wait=1500 --eval-file=$EV/sim.js
unoUrl sim-8001 "http://127.0.0.1:8001/03-del-plano-a-tu-casa/?limpio&nivel=0" --widths=1440 --no-scroll --wait=1500 --eval-file=$EV/sim.js
echo "== simulador y Gantt frente a la v1"
python3 -I "$AQUI/comparar-sim.py" "$B/sim-8000/report.json" "$B/sim-8001/report.json"
echo FIN
