#!/usr/bin/env bash
# respaldo.sh — regenera las imágenes sin WebGL (03-del-plano-a-tu-casa/img/respaldo-*) con el propio motor, como en la
# etapa 4: captura solo el lienzo (eval/solo-lienzo.js) a 1600 × 900 y a 390 × 844 con DPR 2 (780 × 1688), en el
# nivel 3 con el reloj fijo y la casa terminada.
#   tools/verificacion/p3/herr/respaldo.sh              → solo captura (en /tmp/aqf-bloc/p03/final4/resp); míralas
#   tools/verificacion/p3/herr/respaldo.sh --escribir   → además las convierte con herr/convertir.py, que ESCRIBE en
#                                                         img/ (JPG y WebP a 1600, 800 y móvil, ±5 % del peso anterior)
cd /home/user/aquareforma-propuestas || exit 1
R=/tmp/aqf-bloc/p03/final4/resp
mkdir -p "$R"
URL="http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio&calidad=alta&t=8&modo=terminado"
EVL=tools/verificacion/p3/eval/solo-lienzo.js
flock -w 3000 /tmp/aqf-chrome.lock node tools/qa-shot.mjs "$URL" "$R/esc" --widths=1600 --no-scroll --wait=1500 --eval-file=$EVL 2>&1 | grep -E "ISSUES|eval result"
flock -w 3000 /tmp/aqf-chrome.lock node tools/qa-shot.mjs "$URL" "$R/mov" --widths=390 --dpr=2 --no-scroll --wait=1500 --eval-file=$EVL 2>&1 | grep -E "ISSUES|eval result"
if [ ! -f "$R/esc/1600-eval.jpg" ] || [ ! -f "$R/mov/390-eval.jpg" ]; then echo "Faltan capturas en $R"; exit 1; fi
if [ "$1" = "--escribir" ]; then
  python3 -I tools/verificacion/p3/herr/convertir.py
else
  echo "Capturas: $R/esc/1600-eval.jpg y $R/mov/390-eval.jpg. Si valen: $0 --escribir (o python3 -I tools/verificacion/p3/herr/convertir.py)"
fi
