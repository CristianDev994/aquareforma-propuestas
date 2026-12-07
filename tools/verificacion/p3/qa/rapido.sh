#!/usr/bin/env bash
# rapido.sh — prueba de humo tras un cambio (era el lote de QA de la etapa 1): plano, obra, terminado, ficha, movimiento
# reducido al inicio y en terminado, respaldo sin WebGL, niveles 1 y 2, y las horas de tarde y anochecer.
# Uso: tools/verificacion/p3/qa/rapido.sh   (11 cargas, unos 20-30 min con SwiftShader)
# Salida en $B (por defecto /tmp/aqf-bloc/p03/rapido); se salta lo que ya tiene report.json (para repetir, otra B).
B=${B:-/tmp/aqf-bloc/p03/rapido}
AQUI="$(cd "$(dirname "$0")" && pwd)"
. "$AQUI/comun.sh"
uno plano "&calidad=alta&t=8&modo=plano" --widths=1440,390 $E
uno obra "&calidad=alta&t=8&etapa=0.35" --widths=390 $E
uno terminado "&calidad=alta&t=8&modo=terminado" --widths=390 $E
uno ficha "&calidad=alta&t=8&modo=terminado&ficha=piscina" --widths=1440,390 $E
uno rm-inicio "&calidad=alta" --widths=1440,390 --reduced-motion $E
uno rm-terminado "&calidad=alta&modo=terminado" --widths=1440,390 --reduced-motion $E
uno respaldo "&nivel=0&modo=terminado" --widths=1440,390 $E
uno nivel1 "&nivel=1&t=8&modo=terminado" --widths=1440 $E
uno nivel2 "&nivel=2&t=8&modo=terminado" --widths=390 $E
uno tarde "&calidad=alta&t=8&modo=terminado&hora=tarde" --widths=1440 $E
uno anochecer "&calidad=alta&t=8&modo=terminado&hora=anochecer" --widths=1440 $E
echo FIN
