#!/usr/bin/env bash
# guardar.sh — commit y push seguros cuando varios agentes trabajan a la vez en la misma copia.
# Uso (desde cualquier carpeta):  tools/nube/guardar.sh "Mensaje en español" ruta1 [ruta2 ...]
# Solo confirma las rutas indicadas (commit con pathspec), con un cerrojo para no chocar con
# otro agente, y empuja la rama actual con reintentos. Añade al mensaje la firma de la sesión, que se
# lee de un archivo FUERA del repositorio (no se sube): las líneas de atribución de commit que indique
# el entorno de tu sesión, en /tmp/aqf-firma.txt (u otro archivo con AQF_FIRMA=…). Hay que escribirlo
# en cada contenedor nuevo (docs/relevo-3d.md §1). Salidas: 0 guardado y empujado (o nada que guardar);
# 7 falta la firma; 8 commit hecho pero sin empujar; 2-6 y 75, otros errores (mensaje en stderr).
set -u
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$RAIZ" || exit 1
[ $# -ge 2 ] || { echo "Uso: $0 \"mensaje\" ruta [ruta...]" >&2; exit 2; }
MSG="$1"; shift
F="${AQF_FIRMA:-/tmp/aqf-firma.txt}"
[ -s "$F" ] || { echo "Falta $F con las líneas de atribución de commit de tu sesión (no se sube; ver docs/relevo-3d.md §1)" >&2; exit 7; }
FIRMA=$'\n\n'"$(cat "$F")"
RAMA="$(git branch --show-current)"
[ "$RAMA" = "main" ] && { echo "Rama main: no se guarda aquí" >&2; exit 3; }
(
  flock -w 600 9 || { echo "No consigo el cerrojo de git (otro agente lo tiene); reintenta" >&2; exit 75; }
  git add -A -- "$@" || exit 4
  if git diff --cached --quiet -- "$@"; then echo "Nada que guardar en: $*"; exit 0; fi
  git commit -q -m "$MSG$FIRMA" -- "$@" || exit 5
  git log --oneline -1
  for i in 1 2 3 4 5; do
    git push -q origin "$RAMA" 2>/tmp/guardar-push.err && { echo "Empujado a origin/$RAMA"; exit 0; }
    if grep -q "rejected\|fetch first\|non-fast-forward" /tmp/guardar-push.err; then
      git fetch -q origin "$RAMA" && git merge -q --no-edit FETCH_HEAD || { cat /tmp/guardar-push.err >&2; exit 6; }
    fi
    sleep $((i * 4))
  done
  cat /tmp/guardar-push.err >&2
  echo "Commit hecho pero sin empujar. Si el error es 403 o de permisos, para y avisa al usuario; si es de red, se empujará en el siguiente guardado" >&2
  exit 8
) 9>/tmp/aqf-git.lock
