#!/usr/bin/env bash
# ¿Las fotos de «Obras» se cargan y se pintan con el nivel 3? (eval/fotos.js espera a que estén decodificadas)
cd /home/user/aquareforma-propuestas
D=/tmp/aqf-bloc/p01/e4b/qa
mkdir -p "$D"
E=tools/verificacion/p1/eval/fotos.js
U=http://127.0.0.1:8000/01-bajo-el-agua/
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio&ir=obras:-60" $D/f3 --widths=1440 --no-scroll --wait=3000 --eval-file=$E > $D/f3.log 2>&1
grep -H "eval result" $D/f3.log | cut -c1-400
