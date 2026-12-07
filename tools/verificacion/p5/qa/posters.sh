#!/usr/bin/env bash
# Pósters con el propio motor: la portada a 2× en PNG (eval/poster.js, sin el HTML encima) a 1440 y a 390, y los
# WebP de calidad 72 con herr/convertir-poster.py. Quedan en /tmp/aqf-bloc/p05/verif/poster/: copiarlos a
# 05-tu-primer-chapuzon/img/ ya es cambiar la web (y mira antes los -vista.jpg).
# Uso: tools/verificacion/p5/qa/posters.sh > /tmp/aqf-bloc/p05/posters.out 2>&1   (necesita el 8000; unos 10 min)
cd /home/user/aquareforma-propuestas
V=tools/verificacion/p5
O=${O:-/tmp/aqf-bloc/p05/verif}; export O
B=http://127.0.0.1:8000/05-tu-primer-chapuzon/
C=$V/qa/cap.sh
$C "${B}?debug&calidad=alta&t=5&limpio" poster/gen1440 --widths=1440 --no-scroll --wait=1000 --timeout=800 --eval-file=$V/eval/poster.js
$C "${B}?debug&calidad=alta&t=5&limpio" poster/gen390 --widths=390 --no-scroll --wait=1000 --timeout=800 --eval-file=$V/eval/poster.js
python3 $V/herr/convertir-poster.py "$O/poster" 72
echo FIN
