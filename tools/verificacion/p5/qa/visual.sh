#!/usr/bin/env bash
# Revisión visual: una carga por lista de estados con herr/multi.mjs (CDP, SwiftShader), en nivel 3 forzado a 1440
# (cfg, obra, chap y noche-rebose) y en nivel 2 a 390 (movil). Uso: tools/verificacion/p5/qa/visual.sh [lista …]
# Sin argumentos hace las cinco. Salida: /tmp/aqf-bloc/p05/visual/<lista>/<ancho>-<estado>.jpg y report-<ancho>.json
# (consola, excepciones, peticiones fallidas y lo que devuelve cada estado). Necesita el 8000. 2-4 min por lista.
cd /home/user/aquareforma-propuestas
V=tools/verificacion/p5
O=${O:-/tmp/aqf-bloc/p05/visual}
B=http://127.0.0.1:8000/05-tu-primer-chapuzon/
curl -s -o /dev/null http://127.0.0.1:8000/ || (nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 & sleep 1)
for e in ${@:-cfg obra chap noche-rebose movil}; do
  if [ "$e" = movil ]; then u="${B}?debug&calidad=media&t=5&limpio"; w=390; else u="${B}?debug&calidad=alta&t=5&limpio"; w=1440; fi
  mkdir -p "$O/$e"
  echo "== $e $w $(date +%T)"
  flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node $V/herr/multi.mjs "$u" "$O/$e" --width=$w --states=$V/estados/$e.json > "$O/$e.log" 2>&1
  echo "   salida $? $(date +%T)"; tail -1 "$O/$e.log"
done
