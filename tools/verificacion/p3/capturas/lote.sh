#!/usr/bin/env bash
# lote.sh <carpeta> <anchos> <nombre=consulta> ... : capturas con consultas arbitrarias. Añade «?limpio&calidad=alta&»
# delante de cada consulta (lote-n.sh es igual sin forzar la calidad). Ejemplo:
#   tools/verificacion/p3/capturas/lote.sh /tmp/aqf-bloc/p03/horas 1440 "tarde=t=8&etapa=1&hora=tarde" "agx=t=8&etapa=1&tono=agx"
# Con RM=--reduced-motion en el entorno, emula movimiento reducido. Deja <nombre>/ y una copia <nombre>-<ancho>.jpg.
OUT=$(realpath -m "$1"); ANCHOS=$2; shift 2
mkdir -p $OUT
cd /home/user/aquareforma-propuestas || exit 1
for NQ in "$@"; do
  N=${NQ%%=*}; Q=${NQ#*=}
  timeout 400 tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&$Q" $OUT/$N --widths=$ANCHOS --no-scroll --wait=1200 --eval-file=tools/nube/esperar-3d.js ${RM:-} > $OUT/$N.log 2>&1
  grep -h "ISSUES\|rror" $OUT/$N.log | head -5
  for A in ${ANCHOS//,/ }; do cp $OUT/$N/$A-eval.jpg $OUT/$N-$A.jpg 2>/dev/null; done
  [ -f "$OUT/$N/report.json" ] && echo "LISTA $N" || echo "FALTA $N (sin report.json: ¿cerrojo de Chrome ocupado o tiempo agotado?)"
done
echo HECHO
