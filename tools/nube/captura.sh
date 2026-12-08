#!/usr/bin/env bash
# captura.sh — tools/qa-shot.mjs por turnos: en la nube solo hay 4 CPU y WebGL por software,
# así que dos Chrome a la vez se estorban. Mismos argumentos que qa-shot.mjs.
# Uso: tools/nube/captura.sh <url> <carpeta-salida> [--widths=1440] [--no-scroll] [--eval-file=x.js] ...
# Espera su turno (tools/nube/turno.sh, con o sin flock) hasta AQF_ESPERA_CHROME segundos (1200 por defecto)
# y, si no lo consigue, lo dice y sale con 75, sin captura.
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
PY=python3; command -v python3 >/dev/null 2>&1 || PY=python
curl -s -o /dev/null http://127.0.0.1:8000/ || (cd "$RAIZ" && nohup $PY -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 & sleep 1)
exec bash "$RAIZ/tools/nube/turno.sh" "${AQF_ESPERA_CHROME:-1200}" node "$RAIZ/tools/qa-shot.mjs" "$@"
