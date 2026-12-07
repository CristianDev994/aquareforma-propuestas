#!/usr/bin/env bash
# captura.sh — tools/qa-shot.mjs por turnos: en la nube solo hay 4 CPU y WebGL por software,
# así que dos Chrome a la vez se estorban. Mismos argumentos que qa-shot.mjs.
# Uso: tools/nube/captura.sh <url> <carpeta-salida> [--widths=1440] [--no-scroll] [--eval-file=x.js] ...
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
curl -s -o /dev/null http://127.0.0.1:8000/ || (cd "$RAIZ" && nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 & sleep 1)
exec flock -w 420 /tmp/aqf-chrome.lock node "$RAIZ/tools/qa-shot.mjs" "$@"
