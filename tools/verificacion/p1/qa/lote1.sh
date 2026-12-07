#!/usr/bin/env bash
# Lote 1 de la revisión técnica 1 de la propuesta 1 (solo lee el repo): qa-shot con 8 capturas a 1440 y 390
# por defecto, en nivel 3, con movimiento reducido, sin WebGL (?nivel=0) y por file://. Salida en
# /tmp/aqf-bloc/p01/revision/qa-*.
cd /home/user/aquareforma-propuestas
R=/tmp/aqf-bloc/p01/revision
mkdir -p "$R"
U=http://127.0.0.1:8000/01-bajo-el-agua/
run() { local nombre="$1"; shift; echo "=== $nombre $(date +%T)"; tools/nube/captura.sh "$@" > "$R/$nombre.log" 2>&1; echo "exit $? $(date +%T)"; grep -E '^(URL|Browser|@|  eval|ISSUES|- |WARNINGS)' "$R/$nombre.log" | head -40; }
run qa-def  "${U}?limpio" "$R/qa-def" --widths=1440,390 --shots=8 --wait=6000 --timeout=590
run qa-alta "${U}?calidad=alta&limpio" "$R/qa-alta" --widths=1440,390 --shots=8 --wait=6000 --timeout=600 --eval-file=tools/nube/esperar-3d.js
run qa-rm   "${U}?calidad=alta&limpio" "$R/qa-rm" --widths=1440,390 --shots=8 --wait=6000 --timeout=600 --reduced-motion --eval-file=tools/nube/esperar-3d.js
run qa-n0   "${U}?nivel=0&limpio" "$R/qa-n0" --widths=1440,390 --shots=8 --wait=4000 --timeout=400 --eval-file=tools/nube/esperar-3d.js
run qa-file "file:///home/user/aquareforma-propuestas/01-bajo-el-agua/index.html?t=7.3&limpio" "$R/qa-file" --widths=1440,390 --shots=8 --wait=4000 --timeout=400 --eval-file=tools/nube/esperar-3d.js
echo FIN
