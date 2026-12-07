#!/usr/bin/env bash
# run.sh A B C ... : lanza los planes de la revisión visual (genplan.mjs) con multi3.mjs, uno detrás de otro y con el
# cerrojo común de Chrome (espera larga). Salida en $D/out-<plan>/ (capturas e informe.json) y $D/log-<plan>.txt; la
# marcha, en $D/progreso.log. D por defecto: /tmp/aqf-bloc/p03/revision/visual-r1. Si faltan los plan-*.json en D, los
# genera. TOUT: tope de cada plan en segundos (3000 por defecto).
# Ejemplo: tools/verificacion/p3/visual/run.sh C F   (C y F son los más cortos)
AQUI="$(cd "$(dirname "$0")" && pwd)"
D=${D:-/tmp/aqf-bloc/p03/revision/visual-r1}
mkdir -p "$D" && cd "$D" || exit 1
[ -f plan-A.json ] || node "$AQUI/genplan.mjs"
curl -s -o /dev/null http://127.0.0.1:8000/ || (cd /home/user/aquareforma-propuestas && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 & sleep 1)
for p in "$@"; do
  t0=$(date +%s)
  echo "$(date +%T) empieza $p (esperando cerrojo)" >> "$D/progreso.log"
  flock -w 7000 /tmp/aqf-chrome.lock node "$AQUI/multi3.mjs" "$D/plan-$p.json" "$D/out-$p" --timeout=${TOUT:-3000} > "$D/log-$p.txt" 2>&1
  rc=$?
  echo "$(date +%T) fin $p rc=$rc $(( $(date +%s) - t0 ))s" >> "$D/progreso.log"
done
