#!/usr/bin/env bash
# lote.sh <archivo-lista> : cada línea "nombre|url|opciones extra de qa-shot" (ver estados.txt).
# Captura cada estado con tools/nube/captura.sh (hace cola con el cerrojo de Chrome), salta los que ya
# tienen report.json y reintenta hasta 8 veces si Chrome se cae. Salida en /tmp/aqf-bloc/p01/revision/visual.
R=/tmp/aqf-bloc/p01/revision/visual
mkdir -p "$R"
cd /home/user/aquareforma-propuestas
while IFS='|' read -r nombre url extra; do
  [ -z "$nombre" ] && continue
  case "$nombre" in \#*) continue;; esac
  if [ -f "$R/$nombre/report.json" ]; then echo "ya: $nombre"; continue; fi
  for intento in 1 2 3 4 5 6 7 8; do
    echo "== $(date +%T) $nombre (intento $intento)"
    tools/nube/captura.sh "$url" "$R/$nombre" $extra --timeout=580 > "$R/$nombre.log" 2>&1
    if [ -f "$R/$nombre/report.json" ]; then grep -E "ISSUES|eval result|@" "$R/$nombre.log" | head -8; break; fi
    tail -3 "$R/$nombre.log"
  done
done < "$1"
echo "FIN $(date +%T)"
