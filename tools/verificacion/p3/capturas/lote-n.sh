#!/usr/bin/env bash
# lote-n.sh <carpeta> <anchos> <nombre=consulta> ... : como lote.sh, pero solo añade «?limpio&» (sin calidad forzada:
# para probar niveles con nivel=1|2 o la calidad que elige el detector). Ejemplo:
#   tools/verificacion/p3/capturas/lote-n.sh /tmp/aqf-bloc/p03/niveles 1440 "n1=nivel=1&t=8&modo=terminado" "n2=nivel=2&t=8&modo=terminado"
OUT=$(realpath -m "$1"); ANCHOS=$2; shift 2
mkdir -p $OUT
cd /home/user/aquareforma-propuestas || exit 1
for NQ in "$@"; do
  N=${NQ%%=*}; Q=${NQ#*=}
  timeout 400 tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&$Q" $OUT/$N --widths=$ANCHOS --no-scroll --wait=1200 --eval-file=tools/nube/esperar-3d.js ${RM:-} > $OUT/$N.log 2>&1
  grep -h "ISSUES\|rror" $OUT/$N.log | head -5
  for A in ${ANCHOS//,/ }; do cp $OUT/$N/$A-eval.jpg $OUT/$N-$A.jpg 2>/dev/null; done
  [ -f "$OUT/$N/report.json" ] && echo "LISTA $N" || echo "FALTA $N (sin report.json: ¿cerrojo de Chrome ocupado o tiempo agotado?)"
done
echo HECHO
