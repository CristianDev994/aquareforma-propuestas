#!/usr/bin/env bash
# guardar.sh — commit y push seguros cuando varios agentes trabajan a la vez en la misma copia.
# Uso (desde cualquier carpeta):  tools/nube/guardar.sh "Mensaje en español" ruta1 [ruta2 ...]
# Solo confirma las rutas indicadas (commit con pathspec), con un cerrojo para no chocar con
# otro agente, y empuja la rama actual con reintentos. Añade la firma de la sesión al mensaje.
set -u
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$RAIZ" || exit 1
[ $# -ge 2 ] || { echo "Uso: $0 \"mensaje\" ruta [ruta...]" >&2; exit 2; }
MSG="$1"; shift
FIRMA=$'\n\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\nClaude-Session: https://claude.ai/code/session_016T4tevcZWz2PFmUn825mwX'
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
  cat /tmp/guardar-push.err >&2; echo "Commit hecho pero sin empujar (red); se empujará en el siguiente guardado" >&2; exit 0
) 9>/tmp/aqf-git.lock
