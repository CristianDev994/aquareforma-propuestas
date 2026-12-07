#!/usr/bin/env bash
# fichas.sh <carpeta> <ancho> <ficha1> <ficha2> ... : capturas de la maqueta terminada con cada ficha abierta
# (?ficha=<id>; ids: cocina bano suelos fachada terraza instalaciones pladur piscina jardin). EXTRA="&hora=tarde"
# añade parámetros. Ejemplo:
#   tools/verificacion/p3/capturas/fichas.sh /tmp/aqf-bloc/p03/fichas 1440 piscina bano
OUT=$(realpath -m "$1"); ANCHO=$2; shift 2
mkdir -p $OUT
cd /home/user/aquareforma-propuestas || exit 1
for F in "$@"; do
  timeout 300 tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&t=8&etapa=1&ficha=$F${EXTRA:-}" $OUT/$F --widths=$ANCHO --no-scroll --wait=1200 --eval-file=tools/nube/esperar-3d.js > $OUT/$F.log 2>&1
  grep -h "ISSUES\|error\|Error" $OUT/$F.log | head -5
  cp $OUT/$F/$ANCHO-eval.jpg $OUT/$F.jpg 2>/dev/null
  [ -f "$OUT/$F/report.json" ] && echo "LISTA $F" || echo "FALTA $F (sin report.json: ¿cerrojo de Chrome ocupado o tiempo agotado?)"
done
echo HECHO
