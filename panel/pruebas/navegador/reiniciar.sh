#!/bin/bash
# Arranca (o reinicia) el servidor local del panel con el estado vacío: wrangler dev en 127.0.0.1:8787, con el
# panel y la nube. Solo para los procesos que arrancó este mismo guion (los apunta en $SAL/wrangler.pid).
# Necesita node_modules (npm install) y .dev.vars con CODIGO_ALTA=PRUEBA-LOCAL (copia .dev.vars.ejemplo).
set -u
RAIZ="$(cd "$(dirname "$0")/../.." && pwd)"
SAL="${OUT_SERVIDOR:-/tmp/aqf-bloc/panel}"
mkdir -p "$SAL"
if [ -f "$SAL/wrangler.pid" ]; then
  P=$(cat "$SAL/wrangler.pid")
  arbol() { local h; for h in $(pgrep -P "$1"); do echo "$h"; arbol "$h"; done; }
  HIJOS=$(arbol "$P")
  kill "$P" $HIJOS 2>/dev/null
  for i in $(seq 1 20); do ps -p "$P" $HIJOS >/dev/null 2>&1 || break; timeout 0.5 tail -f /dev/null; done
fi
rm -rf "$RAIZ/.wrangler/state"
cd "$RAIZ"
nohup npx wrangler dev --local --port 8787 --ip 127.0.0.1 > "$SAL/wrangler-dev.log" 2>&1 &
echo $! > "$SAL/wrangler.pid"
for i in $(seq 1 60); do grep -q "Ready on" "$SAL/wrangler-dev.log" && break; timeout 1 tail -f /dev/null; done
if grep -q "Ready on" "$SAL/wrangler-dev.log"; then echo "panel local listo en http://127.0.0.1:8787/"; else echo "el servidor local no arranca:"; tail -20 "$SAL/wrangler-dev.log"; exit 1; fi
