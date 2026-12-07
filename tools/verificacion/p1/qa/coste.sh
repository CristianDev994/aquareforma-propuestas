#!/usr/bin/env bash
# Coste por fotograma (llamadas de dibujo y triángulos de Agua._nivel3.info()) por nivel y ancho, con
# eval/coste.js; c-n3-noche baja hasta el final nocturno con ?pie=0.3. Salida en /tmp/aqf-bloc/p01/e4b/qa.
cd /home/user/aquareforma-propuestas
D=/tmp/aqf-bloc/p01/e4b/qa
mkdir -p "$D"
E=tools/verificacion/p1/eval/coste.js
U=http://127.0.0.1:8000/01-bajo-el-agua/
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio" $D/c-n3 --widths=1440 --dpr=2 --no-scroll --wait=1500 --eval-file=$E > $D/c-n3.log 2>&1
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio&pie=0.3" $D/c-n3-noche --widths=1440 --no-scroll --wait=1500 --eval-file=$E > $D/c-n3-noche.log 2>&1
tools/nube/captura.sh "${U}?calidad=media&t=7.3&limpio" $D/c-n2 --widths=1440 --no-scroll --wait=1500 --eval-file=$E > $D/c-n2.log 2>&1
tools/nube/captura.sh "${U}?calidad=media&t=7.3&limpio" $D/c-n2m --widths=390 --dpr=2 --no-scroll --wait=1500 --eval-file=$E > $D/c-n2m.log 2>&1
tools/nube/captura.sh "${U}?calidad=alta&t=7.3&limpio" $D/c-n3m --widths=390 --dpr=2 --no-scroll --wait=1500 --eval-file=$E > $D/c-n3m.log 2>&1
grep -H "eval result" $D/c-*.log | cut -c1-400
