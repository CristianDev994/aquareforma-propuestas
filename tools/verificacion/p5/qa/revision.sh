#!/usr/bin/env bash
# La revisión de la etapa 4, por turnos: contratos en un iframe, precio frente a la v1, teclado y foco, SVG sin 3D,
# qué póster se descarga, ?sin3d, file://, QA de 8 capturas (con la primera bien asentada) y movimiento reducido.
# Uso: tools/verificacion/p5/qa/revision.sh > /tmp/aqf-bloc/p05/revision.out 2>&1
# Necesita el 8000 (captura.sh lo arranca) y el 8001 con la v1 para el precio. Con SwiftShader, 40-60 minutos.
# Juntaba los lotes 2, 3, 5, 6, 7 y 8 de la etapa 4 (que se esperaban unos a otros con marcas FIN: ya no).
cd /home/user/aquareforma-propuestas
V=tools/verificacion/p5
O=${O:-/tmp/aqf-bloc/p05/verif}; export O
B=http://127.0.0.1:8000/05-tu-primer-chapuzon/
V1=http://127.0.0.1:8001/05-tu-primer-chapuzon/
C=$V/qa/cap.sh
curl -s -o /dev/null "$V1" || echo "AVISO: el 8001 (v1) no responde; el precio de la v1 saldrá vacío"
$C "${B}?sin3d&limpio" contratos --widths=1440 --no-scroll --wait=500 --timeout=1000 --eval-file=$V/eval/contratos.js
$C "${V1}?sin3d&limpio" precio-v1 --widths=1440 --no-scroll --wait=1000 --eval-file=$V/eval/precio.js
$C "${B}?sin3d&limpio" precio-v2 --widths=1440 --no-scroll --wait=1000 --eval-file=$V/eval/precio.js
python3 $V/herr/comparar-precio.py "$O/precio-v1/report.json" "$O/precio-v2/report.json"
$C "${B}?limpio" teclado --widths=1440,390 --no-scroll --wait=1000 --timeout=700 --eval-file=$V/eval/teclado.js
$C "${B}?limpio" foco --widths=1440,390 --no-scroll --wait=1500 --timeout=1000 --eval-file=$V/eval/foco.js
$C "${B}?sin3d&limpio" svg --widths=1440,390 --no-scroll --wait=1000 --timeout=1000 --eval-file=$V/eval/svg.js
$C "${B}?sin3d&limpio" posters-red --widths=1440,390 --no-scroll --wait=500 --eval-file=$V/eval/posters-red.js
$C "${B}?sin3d" sin3d --widths=1440,390 --shots=8 --wait=2500 --timeout=600
$C "file:///home/user/aquareforma-propuestas/05-tu-primer-chapuzon/index.html" file --widths=1440,390 --no-scroll --wait=3000
$C "${B}" qa --widths=1440,390 --shots=8 --wait=6000 --settle=5000 --timeout=1000
$C "${B}" qa-rm --widths=1440,390 --shots=8 --wait=4000 --reduced-motion --timeout=1000
echo FIN
