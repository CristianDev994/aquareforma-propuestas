#!/usr/bin/env bash
# Estados sueltos con nombre, una carga por estado (tools/nube/captura.sh + tools/nube/esperar-3d.js).
# Uso: tools/verificacion/p5/qa/estados.sh <carpeta> <ancho> nombre1 "params1" [nombre2 "params2" …]
# Añade t=5&limpio&calidad=alta delante de cada params, salvo que empiece por «!» (entonces va tal cual).
# Ejemplo: tools/verificacion/p5/qa/estados.sh /tmp/aqf-bloc/p05/sueltos 1440 mar "seccion=disena&vista=mar" f27 "fase=2.7"
# Mira <carpeta>/<nombre>/<ancho>-eval.jpg (la captura tras esperar al 3D). Con EXTRA="--settle=…" añades opciones.
R=/home/user/aquareforma-propuestas
OUT=$1; W=$2; shift 2
mkdir -p "$OUT"
cd "$R"
EXTRA=${EXTRA:-}
while [ $# -ge 2 ]; do
  n=$1; p=$2; shift 2
  if [[ "$p" == !* ]]; then q="${p:1}"; else q="t=5&limpio&calidad=alta&$p"; fi
  timeout 900 "$R/tools/nube/captura.sh" "http://127.0.0.1:8000/05-tu-primer-chapuzon/?$q" "$OUT/$n" --widths=$W --no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js $EXTRA > "$OUT/$n.log" 2>&1
  echo "$n: $(grep -E 'ISSUES' "$OUT/$n.log" | head -1) $(grep -o '"listo":[0-9]*' "$OUT/$n.log" | head -1)"
done
