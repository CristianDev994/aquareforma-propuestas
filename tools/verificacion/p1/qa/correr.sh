#!/usr/bin/env bash
# QA de cierre de la etapa 4 de la propuesta 1: qa-shot (--shots=8) en todos los estados y, aparte,
# teclado + impresión con herr/imprimir-teclado.mjs. Salida en /tmp/aqf-bloc/p01/e4b/qa.
cd /home/user/aquareforma-propuestas
D=/tmp/aqf-bloc/p01/e4b/qa
mkdir -p "$D"
U=http://127.0.0.1:8000/01-bajo-el-agua/
tools/nube/captura.sh "$U" $D/std --widths=1440,390 --shots=8 --wait=6000 --timeout=600 > $D/std.log 2>&1
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio" $D/n3 --widths=1440,390 --shots=8 --wait=6000 --timeout=900 > $D/n3.log 2>&1
tools/nube/captura.sh "${U}?calidad=alta&limpio" $D/rm --widths=1440,390 --shots=8 --wait=6000 --reduced-motion --timeout=900 > $D/rm.log 2>&1
tools/nube/captura.sh "${U}?nivel=0&limpio" $D/n0 --widths=1440,390 --shots=8 --wait=2000 > $D/n0.log 2>&1
tools/nube/captura.sh "${U}?nivel=1&t=7.3&limpio" $D/n1 --widths=1440,390 --shots=8 --wait=4000 --timeout=600 > $D/n1.log 2>&1
tools/nube/captura.sh "file:///home/user/aquareforma-propuestas/01-bajo-el-agua/index.html?t=7.3" $D/file --widths=1440 --shots=3 --wait=4000 > $D/file.log 2>&1
flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/p1/herr/imprimir-teclado.mjs "${U}?t=7.3" $D/tecl --width=1440 > $D/tecl-1440.log 2>&1
flock -w 600 /tmp/aqf-chrome.lock node tools/verificacion/p1/herr/imprimir-teclado.mjs "${U}?t=7.3" $D/tecl --width=390 > $D/tecl-390.log 2>&1
grep -H "ISSUES" $D/*.log
