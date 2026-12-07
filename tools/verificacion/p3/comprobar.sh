#!/usr/bin/env bash
# Comprueba la sintaxis de todos los scripts de esta carpeta sin abrir Chrome ni servidores: node --check
# (.mjs y los CommonJS de pw/), los eval de qa-shot envueltos en una función async (resto de .js), bash -n (.sh)
# y py_compile (.py).
# Uso: tools/verificacion/p3/comprobar.sh
P="$(cd "$(dirname "$0")" && pwd)"
T="$(mktemp -d)"
mal=0; n=0
while IFS= read -r f; do
  n=$((n + 1))
  case "$f" in
    *.mjs) node --check "$f" || { echo "MAL $f"; mal=1; } ;;
    */pw/*.js) node --check "$f" || { echo "MAL $f"; mal=1; } ;;
    *.js) { echo '(async () => {'; cat "$f"; echo; echo '})();'; } > "$T/eval.mjs"
          node --check "$T/eval.mjs" || { echo "MAL $f"; mal=1; } ;;
    *.sh) bash -n "$f" || { echo "MAL $f"; mal=1; } ;;
    *.py) PYTHONPYCACHEPREFIX="$T/pyc" python3 -m py_compile "$f" || { echo "MAL $f"; mal=1; } ;;
  esac
done < <(find "$P" -type f \( -name '*.mjs' -o -name '*.js' -o -name '*.sh' -o -name '*.py' \) | sort)
rm -rf "$T"
[ "$mal" = 0 ] && echo "Sintaxis bien en los $n scripts de $P"
exit "$mal"
