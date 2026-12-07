#!/usr/bin/env bash
# Repetición del recorrido de 8 capturas en nivel 3 con más espera (--wait=8000 --settle=6000), para que
# las fotos cargadas en diferido lleguen a pintarse con SwiftShader. Salida en /tmp/aqf-bloc/p01/e4b/qa/n3b.
cd /home/user/aquareforma-propuestas
D=/tmp/aqf-bloc/p01/e4b/qa
mkdir -p "$D"
U=http://127.0.0.1:8000/01-bajo-el-agua/
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio" $D/n3b --widths=1440,390 --shots=8 --wait=8000 --settle=6000 --timeout=1500 > $D/n3b.log 2>&1
grep -H "ISSUES" $D/n3b.log
