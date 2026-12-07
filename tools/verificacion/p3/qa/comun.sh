# comun.sh — lo comparten los lotes de esta carpeta (se carga con «. comun.sh» después de fijar B; no se lanza solo).
# Deja el directorio en la raíz del repo, arranca el servidor 8000 si no responde y define:
#   uno <nombre> <consulta> [opciones de qa-shot]   captura de la P3 con «?limpio» + <consulta> en $B/<nombre>
#   unoUrl <nombre> <url> [opciones de qa-shot]     lo mismo con una URL entera (v1 en el 8001, file://)
# Las dos esperan al cerrojo común de Chrome hasta 50 min (captura.sh solo espera 420 s y luego sale sin avisar),
# se saltan la captura si ya hay $B/<nombre>/report.json (así un lote cortado sigue donde se quedó; para repetirlo
# todo, usa otra carpeta B) y la reintentan hasta 3 veces si no sale.
cd /home/user/aquareforma-propuestas || exit 1
U="http://127.0.0.1:8000/03-del-plano-a-tu-casa/?limpio"
EV=tools/verificacion/p3/eval
E="--no-scroll --wait=1500 --eval-file=tools/nube/esperar-3d.js"
mkdir -p "$B"
curl -s -o /dev/null http://127.0.0.1:8000/ || { nohup python3 -m http.server 8000 --bind 127.0.0.1 >/dev/null 2>&1 & sleep 1; }
res() { grep -E "ISSUES|eval result|ERROR|error|Error|FAILED|failed" | cut -c1-600; }
unoUrl() {
  local n="$1" url="$2" i; shift 2
  for i in 1 2 3; do
    [ -f "$B/$n/report.json" ] && return 0
    echo "== $n (intento $i)"
    flock -w 3000 /tmp/aqf-chrome.lock node tools/qa-shot.mjs "$url" "$B/$n" "$@" 2>&1 | res
  done
  [ -f "$B/$n/report.json" ] || echo "   FALTA $B/$n/report.json"
}
uno() { local n="$1" q="$2"; shift 2; unoUrl "$n" "$U$q" "$@"; }
