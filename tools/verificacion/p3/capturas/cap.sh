#!/usr/bin/env bash
# cap.sh <nombre> "<consulta>" [anchos] [opciones de qa-shot...] → una captura de la maqueta en /tmp/aqf-bloc/p03/cap/<nombre>
# La consulta va detrás de «?limpio&». Ejemplo:
#   tools/verificacion/p3/capturas/cap.sh tarde "calidad=alta&t=8&modo=terminado&hora=tarde" 1440,390
# La imagen buena es <ancho>-eval.jpg; el registro, en /tmp/aqf-bloc/p03/cap/<nombre>.txt.
cd /home/user/aquareforma-propuestas || exit 1
N="$1"; Q="$2"; W="${3:-1440}"; shift 3 2>/dev/null || shift $#
OUT=/tmp/aqf-bloc/p03/cap/$N
mkdir -p "$OUT"
tools/nube/captura.sh "http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&$Q" "$OUT" --widths=$W --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js "$@" > "$OUT.txt" 2>&1
tail -n 12 "$OUT.txt" | grep -E 'eval result|ISSUES|error|Error' | cut -c1-400
# captura.sh sale sin avisar si el cerrojo de Chrome sigue ocupado a los 420 s
[ -f "$OUT/report.json" ] || echo "FALTA $OUT/report.json (¿cerrojo de Chrome ocupado más de 420 s?): repítela"
