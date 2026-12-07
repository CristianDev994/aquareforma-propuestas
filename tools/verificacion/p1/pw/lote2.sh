#!/usr/bin/env bash
# Batería de la revisión técnica 1 de la propuesta 1 (solo lee el repo): robustez (extra.mjs), contraste
# WCAG del texto sobre el agua (contraste.mjs) y peso/LCP por nivel (peso.mjs), contra la v1 en el 8001.
# Necesita los servidores 8000 (repo) y 8001 (v1); ver ../LEEME.md. Tarda más de una hora con SwiftShader.
P="$(cd "$(dirname "$0")" && pwd)"
R=/tmp/aqf-bloc/p01/revision
mkdir -p "$R/extra" "$R/contraste" "$R/peso"
cd "$P"
L() { flock -w 3600 /tmp/aqf-chrome.lock timeout "$1" "${@:2}"; }
for c in renderer iphone sinwebgl2 sinwebgl sinthree contexto print dpr pausa rm; do
  echo "== extra $c $(date +%T)"; L 600 node extra.mjs $c > "$R/extra/$c.json" 2> "$R/extra/$c.err"; echo "exit $? $(date +%T)"
done
U=http://127.0.0.1:8000/01-bajo-el-agua/
echo "== contraste $(date +%T)"
L 900 node contraste.mjs "${U}?calidad=alta&t=7.3&limpio" 1440 n3-1440 > "$R/contraste/n3-1440.json" 2>&1; echo "n3-1440 exit $? $(date +%T)"
L 900 node contraste.mjs "${U}?calidad=alta&t=7.3&limpio" 390 movil n3-390 > "$R/contraste/n3-390.json" 2>&1; echo "n3-390 exit $? $(date +%T)"
L 900 node contraste.mjs "${U}?calidad=alta&limpio" 1440 reducido rm-1440 > "$R/contraste/rm-1440.json" 2>&1; echo "rm-1440 exit $? $(date +%T)"
L 900 node contraste.mjs "${U}?nivel=1&t=7.3&limpio" 1440 n1-1440 > "$R/contraste/n1-1440.json" 2>&1; echo "n1-1440 exit $? $(date +%T)"
L 900 node contraste.mjs "${U}?nivel=1&t=7.3&limpio" 390 movil n1-390 > "$R/contraste/n1-390.json" 2>&1; echo "n1-390 exit $? $(date +%T)"
L 900 node contraste.mjs "${U}?nivel=0&limpio" 1440 n0-1440 > "$R/contraste/n0-1440.json" 2>&1; echo "n0-1440 exit $? $(date +%T)"
L 900 node contraste.mjs "${U}?nivel=0&limpio" 390 movil n0-390 > "$R/contraste/n0-390.json" 2>&1; echo "n0-390 exit $? $(date +%T)"
echo "== peso $(date +%T)"
V=http://127.0.0.1:8001/01-bajo-el-agua/
for spec in "a-def-1440|${U}?limpio|1440|" "a-def-390|${U}?limpio|390|movil" "a-alta-1440|${U}?calidad=alta&limpio|1440|" "a-media-1440|${U}?calidad=media&limpio|1440|" "a-alta-390|${U}?calidad=alta&limpio|390|movil" "a-n0-1440|${U}?nivel=0&limpio|1440|" "a-n0-390|${U}?nivel=0&limpio|390|movil" "v1-1440|${V}?limpio|1440|" "v1-390|${V}?limpio|390|movil"; do
  IFS='|' read -r n u w m <<< "$spec"
  L 400 node peso.mjs "$u" "$w" $m > "$R/peso/$n.json" 2>&1; echo "$n exit $? $(date +%T)"
done
for i in 1 2 3; do
  L 400 node peso.mjs "${U}?limpio" 390 movil lento > "$R/peso/lento-a-390-$i.json" 2>&1; echo "lento a 390 $i exit $?"
  L 400 node peso.mjs "${V}?limpio" 390 movil lento > "$R/peso/lento-v1-390-$i.json" 2>&1; echo "lento v1 390 $i exit $?"
done
for i in 1 2; do
  L 400 node peso.mjs "${U}?limpio" 1440 "" lento > "$R/peso/lento-a-1440-$i.json" 2>&1; echo "lento a 1440 $i exit $?"
  L 400 node peso.mjs "${V}?limpio" 1440 "" lento > "$R/peso/lento-v1-1440-$i.json" 2>&1; echo "lento v1 1440 $i exit $?"
done
python3 resumen-peso.py "$R/peso"
echo FIN $(date +%T)
