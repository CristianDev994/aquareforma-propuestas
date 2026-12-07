#!/usr/bin/env bash
# Texto, atributos, enlaces, roles, orden de tabulación y objetivos táctiles de la propuesta 1 actual (8000)
# frente a la v1 (8001), a 1440 y 390, y comparación con comparar-texto.py. Salida en /tmp/aqf-bloc/p01/revision/texto.
P="$(cd "$(dirname "$0")" && pwd)"
R=/tmp/aqf-bloc/p01/revision/texto
mkdir -p "$R"
cd "$P"
for v in actual:8000 v1:8001; do
  n=${v%%:*}; p=${v##*:}
  flock -w 1500 /tmp/aqf-chrome.lock timeout 300 node texto.mjs "http://127.0.0.1:$p/01-bajo-el-agua/?limpio" 1440 > "$R/texto-$n-1440.json" 2>&1; echo "$n 1440 exit $?"
  flock -w 1500 /tmp/aqf-chrome.lock timeout 300 node texto.mjs "http://127.0.0.1:$p/01-bajo-el-agua/?limpio" 390 movil > "$R/texto-$n-390.json" 2>&1; echo "$n 390 exit $?"
done
for w in 1440 390; do
  echo "== $w"; python3 comparar-texto.py "$R/texto-actual-$w.json" "$R/texto-v1-$w.json"
done
