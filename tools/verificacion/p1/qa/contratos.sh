#!/usr/bin/env bash
# Contratos de window.Agua (12 métodos en 3D, 10 en el nivel 1), ganchos del DOM y SEO con eval/contratos.js.
# Salida en /tmp/aqf-bloc/p01/e4b/qa (k3 = nivel 3 a 1440 y 390; k1 = nivel 1 a 1440).
cd /home/user/aquareforma-propuestas
D=/tmp/aqf-bloc/p01/e4b/qa
mkdir -p "$D"
E=tools/verificacion/p1/eval/contratos.js
U=http://127.0.0.1:8000/01-bajo-el-agua/
tools/nube/captura.sh "${U}?calidad=alta&t=7.3" $D/k3 --widths=1440,390 --no-scroll --wait=1500 --eval-file=$E > $D/k3.log 2>&1
tools/nube/captura.sh "${U}?nivel=1&t=7.3" $D/k1 --widths=1440 --no-scroll --wait=1500 --eval-file=$E > $D/k1.log 2>&1
grep -H "ISSUES" $D/k3.log $D/k1.log
