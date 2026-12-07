#!/usr/bin/env bash
# Coste por fotograma y peso por nivel (eval/peso.js con ?nivel=3, 2 y 1 a 1440 y 390), el desglose por objeto y
# pasada en nivel 3, y las dos tablas del diario. Uso: tools/verificacion/p5/qa/coste.sh > /tmp/aqf-bloc/p05/coste.out 2>&1
# Necesita el 8000. Con SwiftShader, unos 30 minutos. Juntaba los lotes 1, 4 y 8 de la etapa 4.
cd /home/user/aquareforma-propuestas
V=tools/verificacion/p5
O=${O:-/tmp/aqf-bloc/p05/verif}; export O
B=http://127.0.0.1:8000/05-tu-primer-chapuzon/
C=$V/qa/cap.sh
for n in 3 2 1; do
  $C "${B}?debug&limpio&t=5&nivel=$n" m$n --widths=1440,390 --no-scroll --wait=1500 --timeout=1000 --eval-file=$V/eval/peso.js
done
$C "${B}?debug&limpio&t=5&nivel=3" desglose --widths=1440 --no-scroll --wait=1500 --timeout=600 --eval-file=$V/eval/desglose.js
python3 $V/herr/tabla-coste.py "$O" m
python3 $V/herr/tabla-peso.py "$O" m
echo FIN
