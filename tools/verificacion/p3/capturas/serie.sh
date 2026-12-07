#!/usr/bin/env bash
# serie.sh <carpeta> <ancho> <etapa1> <etapa2> ... : capturas de la maqueta en varios momentos de la obra (?etapa=0..1,
# cortes de fase en AQF.FASES de js/main.js). EXTRA="&hora=tarde" añade parámetros. Ejemplo:
#   tools/verificacion/p3/capturas/serie.sh /tmp/aqf-bloc/p03/obra 1440 0.07 0.2 0.27 0.465 0.63 0.84
OUT=$(realpath -m "$1"); ANCHO=$2; shift 2
mkdir -p $OUT
cd /home/user/aquareforma-propuestas || exit 1
for E in "$@"; do
  timeout 300 tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&t=8&etapa=$E${EXTRA:-}" $OUT/e$E --widths=$ANCHO --no-scroll --wait=1200 --eval-file=tools/nube/esperar-3d.js > $OUT/e$E.log 2>&1
  grep -h "ISSUES\|error\|Error" $OUT/e$E.log | head -5
  cp $OUT/e$E/$ANCHO-eval.jpg $OUT/e$E.jpg 2>/dev/null
  [ -f "$OUT/e$E/report.json" ] || echo "FALTA e$E (sin report.json: ¿cerrojo de Chrome ocupado o tiempo agotado?)"
done
echo HECHO
