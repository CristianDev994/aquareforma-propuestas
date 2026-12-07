#!/usr/bin/env bash
# cap.sh <url> <nombre> [opciones de qa-shot]: tools/nube/captura.sh con reintentos si el cerrojo de Chrome no
# llega a tiempo (captura.sh espera turno 420 s y, si no lo consigue, sale sin escribir nada).
# La salida va a $O/<nombre>/ (report.json y capturas) y el registro a $O/<nombre>.log.
# O=/tmp/aqf-bloc/p05/verif por defecto; cámbialo con O=… delante.
cd /home/user/aquareforma-propuestas
O=${O:-/tmp/aqf-bloc/p05/verif}
url="$1"; nom="$2"; shift 2
mkdir -p "$(dirname "$O/$nom")"
for i in 1 2 3 4 5 6; do
  echo "== $nom intento $i $(date +%T)"
  timeout 1500 tools/nube/captura.sh "$url" "$O/$nom" "$@" > "$O/$nom.log" 2>&1; s=$?
  if [ -s "$O/$nom.log" ] || [ $s -eq 0 ]; then echo "   salida $s $(date +%T)"; grep -E "ISSUES|CONSOLE|FAILED|HTTP" "$O/$nom.log" | head -8; exit 0; fi
  echo "   sin cerrojo (salida $s), reintento"
done
exit 1
