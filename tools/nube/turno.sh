#!/usr/bin/env bash
# turno.sh — ejecuta un comando con el cerrojo de Chrome (un navegador cada vez), con o sin flock.
# Uso: tools/nube/turno.sh <segundos-de-espera> <comando> [argumentos...]
#   tools/nube/turno.sh 3600 timeout 900 node tools/verificacion/nucleo/contexto.mjs "<url>" "#lienzo"
# Es la receta «flock -w 3600 /tmp/aqf-chrome.lock timeout 900 node …» de docs/relevo-3d.md §5, que también
# funciona sin flock (Git Bash en Windows, macOS): ahí el cerrojo es el directorio $AQF_TMP/aqf-chrome.lock.d
# (AQF_TMP es /tmp por defecto; en Git Bash, /tmp es la carpeta temporal de Windows). captura.sh usa el mismo.
# Si no consigue turno, lo dice y sale con 75 sin ejecutar nada; si no, sale con el código del comando.
ESPERA="${1:?Uso: turno.sh <segundos> <comando> [argumentos...]}"; shift
[ $# -ge 1 ] || { echo "Uso: turno.sh <segundos> <comando> [argumentos...]" >&2; exit 2; }
TMPD="${AQF_TMP:-/tmp}"
sinTurno() { echo "turno.sh: sin turno de Chrome en ${ESPERA} s (cerrojo $1): no se ha ejecutado nada; reintenta" >&2; exit 75; }
if command -v flock >/dev/null 2>&1; then
  flock -E 75 -w "$ESPERA" "$TMPD/aqf-chrome.lock" "$@"
  rc=$?; [ $rc -eq 75 ] && sinTurno "$TMPD/aqf-chrome.lock"; exit $rc
fi
L="$TMPD/aqf-chrome.lock.d"; n=0
until mkdir "$L" 2>/dev/null; do
  p="$(cat "$L/pid" 2>/dev/null)"
  if [ -n "$p" ] && ! kill -0 "$p" 2>/dev/null; then rm -rf "$L"; continue; fi
  n=$((n + 1)); [ $n -ge "$ESPERA" ] && sinTurno "$L"
  sleep 1
done
echo $$ > "$L/pid"
trap 'rm -rf "$L"' EXIT
"$@"
